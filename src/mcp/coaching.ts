import { champ } from '../data/champions';
import { compareBranches, saveLineBranch } from '../engine/branchDiff';
import { discordSafe, formatDiscordBrief } from '../engine/brief';
import { projectSeries, tier1Cliff } from '../engine/cliff';
import { act, activeGame, currentStep, other, setActive, sideOfTeam, teamOnSide } from '../engine/draft';
import { OBJECTIVES, autoStep, draftEdgeTrajectory, evaluate, pinchBanTargets, poolStatus, recommend } from '../engine/macro';
import { forecastPoolCost, poolEntropy, type Depth } from '../engine/poolCost';
import { analyzePoolSurvival, survivalStatus } from '../engine/poolSurvival';
import type { Series, Side, TeamKey } from '../engine/types';

/** Follow the team across side swaps. Each phase starts on the unmodified #1 forecast. */
function* banTurns(series: Series, actor: TeamKey): Generator<Series, void> {
  let line = series;
  let seenPhaseOne = false;
  while (true) {
    const game = activeGame(line);
    const step = currentStep(game);
    if (!step) {
      if (seenPhaseOne || line.active + 1 >= line.format) return;
      line = setActive(line, line.active + 1);
      continue;
    }
    if (step.kind === 'ban' && teamOnSide(game, step.side) === actor) {
      if (step.phase === 'Ban Phase 2') {
        yield line;
        return;
      }
      if (!seenPhaseOne) yield line;
      seenPhaseOne = true;
    }
    line = autoStep(line);
  }
}

function rankBans(line: Series, target: TeamKey, limit: number) {
  const game = activeGame(line);
  const step = currentStep(game)!;
  const pools = poolStatus(line, target);
  const filled = game.roles[sideOfTeam(game, target)];
  const scouted = pools.filter(p => p.entries.some(e => e.tier !== 'Pocket')).map(p => p.role);
  const core = pools.map(p => ({
    role: p.role,
    open: p.entries.filter(e => e.state === 'open' && e.tier !== 'Pocket').map(e => e.champ),
  }));
  const entropy = (ban?: string) => poolEntropy(Object.fromEntries(
    core.map(p => [p.role, p.open.filter(id => id !== ban).length]),
  ) as Depth, scouted);
  const hBefore = entropy();
  const baseline = tier1Cliff(line, line.mode, target);
  const targets = pinchBanTargets(line, target, limit).map(({ champ: id, value, reasons }) => {
    // Use the same undrafted role order as pinchBanTargets, including flex denials.
    const pool = pools.find(p => !filled[p.role] &&
      p.entries.some(e => e.champ === id && e.state === 'open'))!;
    const role = pool.role;
    const before = core.find(p => p.role === role)!.open;
    const remaining = before.filter(c => c !== id);
    const hAfter = entropy(id);
    const after = tier1Cliff(act(line, id), line.mode, target);
    const base = baseline.roles.find(r => r.role === role)!;
    const projected = after.roles.find(r => r.role === role)!;
    // The cliff counts start-of-game supply. Only changed picks can affect later games.
    const cliff = projected.cells.slice(line.active).map(cell => ({
      game: cell.game,
      openTier1: cell.open.length,
      delta: cell.open.length - base.cells[cell.game - 1].open.length,
      belowDemand: cell.open.length < after.demand,
    }));
    return {
      champ: id, name: champ(id).name, role, score: value,
      survivalTier: survivalStatus(before.length), comfortBefore: before.length,
      remainingComfort: remaining, comfortAfter: remaining.length, tierAfter: survivalStatus(remaining.length),
      deltaH: hBefore === null || hAfter === null ? null : hAfter - hBefore,
      cliff, rationale: reasons.map(r => r.label).join(' · '),
    };
  });
  return { phase: step.phase, slot: step.label, game: game.n, side: step.side, targets };
}

export function banSheet(series: Series, side: Side, limit: number) {
  const game = activeGame(series);
  const actor = teamOnSide(game, side);
  const target = other(actor);
  const phases = Array.from(banTurns(series, actor), line => rankBans(line, target, limit));
  return { game: game.n, slot: currentStep(game)?.label, mode: series.mode, side, actor, target, phases };
}

export function compareLocks(series: Series, champA: string, champB: string) {
  const a = act(series, champA);
  const b = act(series, champB);
  const first = saveLineBranch(series, a, champ(champA).name);
  const pair = saveLineBranch(first.series, b, champ(champB).name);
  const branch = (id: string) => pair.series.branches.find(x => x.id === id)!;
  const diff = compareBranches(branch(first.id), branch(pair.id), series.away, series);
  const edge = (line: Series) => {
    const { blue, red } = evaluate(line);
    return OBJECTIVES.map(({ axis }) => blue.radar[axis] - red.radar[axis]);
  };
  const x = edge(a);
  const y = edge(b);
  const objectives = OBJECTIVES.map(({ axis, name }, i) => ({ axis, name, a: x[i], b: y[i], delta: y[i] - x[i] }));
  const forecast = (line: Series) => forecastPoolCost(series, projectSeries(line, series.mode));
  const costsA = forecast(a);
  const costsB = forecast(b);
  const fallout = costsA.map((cost, i) => {
    const team = (key: TeamKey) => ({
      a: cost[key].after, b: costsB[i][key].after,
      entropyA: cost[key].hAfter, entropyB: costsB[i][key].hAfter,
    });
    return { game: cost.nextGame, home: team('home'), away: team('away') };
  });
  return {
    game: activeGame(series).n, slot: currentStep(activeGame(series))?.label, mode: series.mode,
    perspective: diff.perspective, delta: 'B - A',
    a: { champ: champA, name: champ(champA).name, edge: diff.a.edge },
    b: { champ: champB, name: champ(champB).name, edge: diff.b.edge },
    edgeDelta: diff.edgeDelta, teams: diff.teams, objectives, burns: diff.burns, fallout,
  };
}

/** Keep the entire stage call at the smallest budget. Append the desk brief only when it fits. */
export function stageBrief(series: Series, maxChars: number): string {
  const game = activeGame(series);
  const step = currentStep(game)!;
  const top = recommend(series, 1)[0];
  const tp = draftEdgeTrajectory(series).turningPoint;
  const survival = analyzePoolSurvival(series, series.away);
  const actor = teamOnSide(game, step.side);
  const [turn] = banTurns(series, actor);
  const ban = turn && pinchBanTargets(turn, other(actor), 1)[0];
  const alert = (row: typeof survival.target) => row &&
    `${discordSafe(series[row.team].tag, 8)} ${row.role} ${row.status} · ${row.left.length} comfort left`;
  const alerts = [alert(survival.target), alert(survival.guard)].filter(Boolean);
  const signed = (n: number) => n > 0 ? `+${n}` : String(n);
  const summary = [
    `**Coach Brief · G${game.n} ${step.label} · ${step.side} ${step.kind}**`,
    `#1 ${champ(top.champ).name} ${top.role ?? ''} (${signed(top.score)})`,
    tp && `Turning Point · ${tp.slot} ${champ(tp.champId).name} ${signed(tp.delta)}`,
    `2026 · ${OBJECTIVES.map(o => o.name).join(' · ')}`,
    ban && `Pinch-ban G${activeGame(turn).n} ${currentStep(activeGame(turn))!.label} · ${champ(ban.champ).name}`,
    `Fearless G${survival.game} · ${alerts.join(' / ') || discordSafe(survival.alert, 130)}`,
  ].filter(Boolean).join('\n');
  const full = `${summary}\n\n${formatDiscordBrief(series)}`;
  return full.length <= maxChars ? full : summary.slice(0, maxChars);
}
