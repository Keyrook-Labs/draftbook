import { champ } from '../data/champions';
import { compareBranches, saveLineBranch } from '../engine/branchDiff';
import { discordSafe, formatDiscordBrief } from '../engine/brief';
import { projectSeries, tier1Cliff } from '../engine/cliff';
import { act, activeGame, canAct, currentStep, other, setActive, setMode, sideOfTeam, teamOnSide } from '../engine/draft';
import { OBJECTIVES, autoStep, draftEdgeTrajectory, evaluate, pinchBanTargets, poolStatus, recommend } from '../engine/macro';
import { forecastPoolCost, poolEntropy, type Depth } from '../engine/poolCost';
import { analyzePoolSurvival, survivalStatus } from '../engine/poolSurvival';
import type { FearlessMode, Series, Side, TeamKey } from '../engine/types';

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

/**
 * Replay an explicit sequence of champion locks/bans from the active Fearless slot,
 * enforcing legality at every turn and reporting step-by-step edge deltas and next calls.
 */
export function simulateSequence(
  series: Series,
  champIds: readonly string[],
  mode?: FearlessMode,
) {
  let line = mode && mode !== series.mode ? setMode(series, mode) : series;
  const startGame = activeGame(line);
  const startSlot = currentStep(startGame)?.label ?? 'complete';
  const startEdge = evaluate(line).edge;
  const steps: Array<{
    step: number;
    game: number;
    slot: string;
    side: Side;
    kind: 'ban' | 'pick';
    champ: string;
    name: string;
    edgeBefore: number;
    edgeAfter: number;
    delta: number;
  }> = [];

  for (let i = 0; i < champIds.length; i += 1) {
    const g = activeGame(line);
    const cur = currentStep(g);
    if (!cur) throw new Error(`Step ${i + 1}: Game ${g.n} draft is already complete.`);
    const id = champIds[i];
    const check = canAct(line, id);
    if (!check.ok) throw new Error(`Step ${i + 1} (${cur.label}): ${check.reason}`);
    const edgeBefore = evaluate(line).edge;
    line = act(line, id);
    const edgeAfter = evaluate(line).edge;
    steps.push({
      step: i + 1,
      game: g.n,
      slot: cur.label,
      side: cur.side,
      kind: cur.kind,
      champ: id,
      name: champ(id).name,
      edgeBefore,
      edgeAfter,
      delta: Number((edgeAfter - edgeBefore).toFixed(1)),
    });
  }

  const endGame = activeGame(line);
  const nextStep = currentStep(endGame);
  const evalEnd = evaluate(line);
  const nextRecs = nextStep ? recommend(line, 3).map((r) => ({
    champ: r.champ,
    name: champ(r.champ).name,
    role: r.role,
    score: r.score,
  })) : [];

  return {
    mode: line.mode,
    startGame: startGame.n,
    startSlot,
    startEdge,
    endGame: endGame.n,
    nextSlot: nextStep?.label ?? 'complete',
    finalEdge: evalEnd.edge,
    netDelta: Number((evalEnd.edge - startEdge).toFixed(1)),
    damageSplit: {
      blue: evalEnd.blue.damage,
      red: evalEnd.red.damage,
    },
    steps,
    nextRecommendations: nextRecs,
  };
}

/**
 * Full scouting dossier for a squad (opponent by default, or own squad for self-scout):
 * per-role Signature/Comfort/Pocket depth, Fearless pool erosion, cliff risk, and top target bans.
 */
export function opponentDossier(series: Series, team: TeamKey = 'away', banLimit = 5) {
  const game = activeGame(series);
  const squad = series[team];
  const side = sideOfTeam(game, team);
  const pools = poolStatus(series, team);
  const survival = analyzePoolSurvival(series, squad);
  const cliff = tier1Cliff(series, series.mode, team);
  const topBans = pinchBanTargets(series, team, banLimit).map((b) => ({
    champ: b.champ,
    name: champ(b.champ).name,
    value: b.value,
    reasons: b.reasons.map((r) => r.label),
  }));

  const roles = pools.map((p) => {
    const openCore = p.entries.filter((e) => e.state === 'open' && e.tier !== 'Pocket');
    const locked = p.entries.filter((e) => e.state !== 'open');
    const cliffRole = cliff.roles.find((r) => r.role === p.role);
    const futureMin = cliffRole ? Math.min(...cliffRole.cells.slice(series.active).map((c) => c.open.length)) : 0;
    const rosterEntry = squad.roster.find((r) => r.role === p.role);
    return {
      role: p.role,
      player: p.player,
      filledInGame: game.roles[side][p.role] ? champ(game.roles[side][p.role]!).name : null,
      openCoreCount: openCore.length,
      survivalTier: survivalStatus(openCore.length),
      openChampions: p.entries.filter((e) => e.state === 'open').map((e) => {
        const meta = rosterEntry?.pool.find((m) => m.champ === e.champ);
        return {
          champ: e.champ,
          name: champ(e.champ).name,
          tier: e.tier,
          games: meta?.games ?? null,
          winRate: meta?.winRate ?? null,
        };
      }),
      lockedOrSpent: locked.map((e) => ({
        champ: e.champ,
        name: champ(e.champ).name,
        state: e.state,
      })),
      minProjectedTier1Supply: futureMin,
    };
  });

  const mostVulnerable = [...roles].sort((a, b) => a.openCoreCount - b.openCoreCount)[0] ?? null;
  return {
    game: game.n,
    mode: series.mode,
    teamKey: team,
    teamName: squad.name,
    teamTag: squad.tag,
    side,
    fearlessAlert: survival.alert,
    firstCliffGame: cliff.first?.game ?? null,
    mostVulnerableRole: mostVulnerable ? {
      role: mostVulnerable.role,
      player: mostVulnerable.player,
      openCoreCount: mostVulnerable.openCoreCount,
      survivalTier: mostVulnerable.survivalTier,
    } : null,
    roles,
    topTargetBans: topBans,
  };
}
