import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { champ } from '../data/champions';
import { demoMidSeries } from '../data/presets';
import { act, activeGame, setActive } from '../engine/draft';
import { OBJECTIVES, autoFill, autoStep, evaluate, pinchBanTargets, recommend } from '../engine/macro';
import { formatDiscordBrief } from '../engine/brief';
import { projectSeries, tier1Cliff } from '../engine/cliff';
import { forecastPoolCost } from '../engine/poolCost';
import type { banSheet, compareLocks } from './coaching';
import { executeTool, handleMcpRequest, PARSE_ERROR, resolveChampion, TOOLS } from './server';

describe('DRAFTBOOK JetBrains Junie MCP Server', () => {
  it('initializes and advertises all 10 Fearless coaching tools', () => {
    const init = handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' }) as { result: { serverInfo: { name: string } } };
    expect(init.result.serverInfo).toEqual({ name: 'draftbook-mcp', version: '3.14.0' });
    const list = handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) as { result: { tools: typeof TOOLS } };
    expect(list.result.tools.map((t) => t.name)).toEqual([
      'draftbook_recommend_next',
      'draftbook_2ply_tree',
      'draftbook_fearless_cliff',
      'draftbook_grid_proof',
      'draftbook_edge_trajectory',
      'draftbook_ban_sheet',
      'draftbook_compare_branches',
      'draftbook_stage_brief',
      'draftbook_simulate_sequence',
      'draftbook_opponent_dossier',
    ]);
  });

  it('executes recommend, 2-ply lookahead, Fearless cliff, and 745-series GRID proof live', () => {
    const rec = handleMcpRequest({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'draftbook_recommend_next', arguments: { limit: 3 } } }) as { result: { content: { text: string }[]; isError: boolean } };
    expect(rec.result.isError).toBe(false);
    const recData = JSON.parse(rec.result.content[0].text);
    expect(recData.recommendations).toHaveLength(3);

    const tree = handleMcpRequest({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'draftbook_2ply_tree', arguments: {} } }) as { result: { content: { text: string }[]; isError: boolean } };
    expect(tree.result.isError).toBe(false);

    const cliff = handleMcpRequest({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'draftbook_fearless_cliff', arguments: {} } }) as { result: { content: { text: string }[]; isError: boolean } };
    const cliffData = JSON.parse(cliff.result.content[0].text);
    expect(cliffData.hard.totalsByGame.length).toBeGreaterThanOrEqual(3);

    const proof = handleMcpRequest({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'draftbook_grid_proof', arguments: {} } }) as { result: { content: { text: string }[]; isError: boolean } };
    const proofData = JSON.parse(proof.result.content[0].text);
    expect(proofData.corpus.series).toBe(745);
    expect(proofData.pickAccuracy.eb.rate).toBe(65.8);

    const traj = handleMcpRequest({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'draftbook_edge_trajectory', arguments: {} } }) as { result: { content: { text: string }[]; isError: boolean } };
    expect(traj.result.isError).toBe(false);
    const trajData = JSON.parse(traj.result.content[0].text);
    expect(trajData.points.length).toBeGreaterThanOrEqual(4);
    expect(trajData.turningPoint.slot).not.toBe('BP1');
  });

  type CallResult = { id: unknown; result?: { content: { text: string }[]; isError: boolean }; error?: { code: number } };
  const call = (args: unknown, id = 10) =>
    handleMcpRequest({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'draftbook_2ply_tree', arguments: args } }) as CallResult;

  it('answers null/array params and non-object messages instead of dropping the request', () => {
    const nullParams = handleMcpRequest({ jsonrpc: '2.0', id: 8, method: 'tools/call', params: null }) as CallResult;
    expect(nullParams.id).toBe(8);
    expect(nullParams.result?.isError).toBe(true);
    expect(nullParams.result?.content[0].text).toMatch(/Unknown MCP tool/);
    const arrayArgs = handleMcpRequest({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'draftbook_recommend_next', arguments: [] } }) as CallResult;
    expect(arrayArgs.result?.isError).toBe(false);
    expect((handleMcpRequest(null) as CallResult).error?.code).toBe(-32600);
    expect((handleMcpRequest([1]) as CallResult).error?.code).toBe(-32600);
    expect(handleMcpRequest({ jsonrpc: '2.0', method: 'notifications/cancelled', params: null })).toBeNull();
    expect(PARSE_ERROR.error.code).toBe(-32700);
  });

  it('2-ply tree resolves display names and reports illegal locks as errors, never a silent null', () => {
    const top = JSON.parse(call({}).result!.content[0].text);
    expect(top.lock.champ).toBeTruthy();
    expect(top.lines.length).toBeGreaterThan(0);

    expect(resolveChampion('Lee Sin')).toBe('leesin');
    expect(resolveChampion("K'Sante")).toBe('ksante');
    const byName = call({ champion: champ(top.lock.champ).name });
    expect(byName.result?.isError).toBe(false);
    expect(JSON.parse(byName.result!.content[0].text).lock.champ).toBe(top.lock.champ);

    const unknown = call({ champion: 'Not A Champ' });
    expect(unknown.result?.isError).toBe(true);
    expect(unknown.result?.content[0].text).toMatch(/Unknown champion/);

    const used = activeGame(demoMidSeries()).actions[0];
    const illegal = call({ champion: used });
    expect(illegal.result?.isError).toBe(true);
    expect(illegal.result?.content[0].text).toMatch(/already used/);
    expect(illegal.result?.content[0].text).not.toBe('null');
  });
});

const bans = (args = {}) => executeTool('draftbook_ban_sheet', args) as ReturnType<typeof banSheet>;
const compare = (args = {}) => executeTool('draftbook_compare_branches', args) as ReturnType<typeof compareLocks>;
const brief = (args = {}) => executeTool('draftbook_stage_brief', args) as string;

describe('G3 BP4 coaching calls', () => {
  const series = demoMidSeries();

  it('follows the on-clock team across the G4 side swap and ranks only legal, unfilled roles in each phase', () => {
    const sheet = bans();
    expect(sheet).toMatchObject({ game: 3, slot: 'BP4', side: 'blue', actor: 'home', target: 'away' });
    expect(sheet.phases.map(p => [p.game, p.phase, p.slot])).toEqual([[4, 'Ban Phase 1', 'RB1'], [4, 'Ban Phase 2', 'RB4']]);
    const g4 = setActive(autoFill(series), 3);
    for (const [i, turn] of [autoStep(g4), autoFill(g4, 12)].entries()) {
      const { targets } = sheet.phases[i];
      expect(targets.map(t => t.champ)).toEqual(pinchBanTargets(turn, 'away', 5).map(t => t.champ));
      expect(targets.length).toBeGreaterThan(0);
      for (const t of targets) {
        expect(activeGame(turn).roles.blue[t.role]).toBeUndefined();
        expect(t.name).toBe(champ(t.champ).name);
        expect(t.rationale).toContain(t.role);
        expect(t.remainingComfort).not.toContain(t.champ);
        expect(t.cliff.map(c => c.game)).toEqual([4, 5]);
        expect(t.cliff[0].delta).toBe(0);
        expect(() => act(turn, t.champ)).not.toThrow();
      }
    }
    expect(sheet.phases[0].targets[0]).toMatchObject({
      champ: 'azir', role: 'MID', survivalTier: 'PINCH RISK', comfortBefore: 2,
      remainingComfort: ['hwei'], tierAfter: 'CRITICAL', deltaH: -5,
    });
    expect(bans({ side: 'blue', limit: 1 }).phases.map(p => p.targets.length)).toEqual([1, 1]);
  });

  it('reverses targets for Red and measures G5 supply against the unmodified forecast', () => {
    const sheet = bans({ side: 'red', limit: 8 });
    expect(sheet).toMatchObject({ actor: 'away', target: 'home' });
    expect(sheet.phases.map(p => p.slot)).toEqual(['BB1', 'BB4']);
    const { targets } = sheet.phases[0];
    expect(targets).toHaveLength(8);
    const turn = setActive(autoFill(series), 3);
    const lead = targets[0];
    const supply = (s: typeof series) => tier1Cliff(s).roles.find(r => r.role === lead.role)!.cells[4].open.length;
    const after = supply(act(turn, lead.champ));
    expect(lead.cliff[1]).toMatchObject({ game: 5, openTier1: after, delta: after - supply(turn) });
    expect(lead.cliff[1].delta).not.toBe(0);
  });

  it('compares the two immediate locks with signed team and objective deltas, then projects both drafts', () => {
    const result = compare();
    const [first, second] = recommend(series, 2);
    const a = act(series, first.champ);
    const b = act(series, second.champ);
    expect(result.a).toMatchObject({ champ: first.champ, edge: evaluate(a).edge });
    expect(result.b).toMatchObject({ champ: second.champ, edge: evaluate(b).edge });
    expect(result.edgeDelta).toBeCloseTo(evaluate(b).edge - evaluate(a).edge);
    expect(result.teams[0].damage.delta).toEqual({ ad: 4, ap: -4, trueDmg: 0 });
    expect(result.teams[0].spikes.delta).toEqual({ early: -4, mid: 2, late: 9 });
    expect(result.objectives).toEqual(OBJECTIVES.map(({ axis, name }) => {
      const edge = (line: typeof series) => evaluate(line).blue.radar[axis] - evaluate(line).red.radar[axis];
      return { axis, name, a: edge(a), b: edge(b), delta: edge(b) - edge(a) };
    }));
    expect(result.fallout.map(r => r.game)).toEqual([4, 5]);
    for (const [key, line] of [['a', a], ['b', b]] as const) {
      const costs = forecastPoolCost(series, projectSeries(line, series.mode));
      costs.forEach((cost, i) => {
        expect(result.fallout[i].home[key]).toEqual(cost.home.after);
        expect(result.fallout[i].away[key]).toEqual(cost.away.after);
      });
    }
  });

  it('resolves both display-name arguments, respects independent defaults and permits identical locks', () => {
    const x = compare({ champA: 'Lee Sin' });
    const y = compare({ champA: x.b.name, champB: 'Lee Sin' });
    expect(x.a.champ).toBe('leesin');
    expect(x.b.champ).toBe(recommend(series, 2)[1].champ);
    expect(y.edgeDelta).toBeCloseTo(-x.edgeDelta);
    expect(y.b).toEqual(x.a);
    const same = compare({ champB: recommend(series, 1)[0].champ });
    expect(same.edgeDelta).toBe(0);
    expect(same.burns.onlyA).toEqual([]);
  });

  it.each([500, 750, 1900, 2000])('keeps a complete, deterministic Markdown call within %i characters', maxChars => {
    const text = brief({ maxChars });
    expect(text).toBe(brief({ maxChars }));
    expect(text.length).toBeLessThanOrEqual(maxChars);
    for (const detail of ['G3 BP4', '#1 Renekton', 'Turning Point · RP2 Aurora -8.1', 'Pinch-ban G4 RB1 · Azir',
      'Fearless G4', 'APX SUP CRITICAL', 'C9 JGL CRITICAL', ...OBJECTIVES.map(o => o.name)]) {
      expect(text).toContain(detail);
    }
    if (maxChars === 1900) {
      expect(text).toBe(brief());
      expect(text).toContain(formatDiscordBrief(series));
    }
  });

  it.each([
    ['ban_sheet', { limit: 0 }, /limit/], ['ban_sheet', { limit: 9 }, /limit/],
    ['ban_sheet', { limit: 1.5 }, /integer/], ['ban_sheet', { side: 'home' }, /side/],
    ['compare_branches', { champA: "K'Sante" }, /K'Sante is Fearless-locked/],
    ['compare_branches', { champB: 'not a champ' }, /Unknown champion/],
    ['compare_branches', { champB: 'Aurora' }, /already used/],
    ['compare_branches', { champA: 1 }, /champA/],
    ['stage_brief', { maxChars: 499 }, /maxChars/], ['stage_brief', { maxChars: 2001 }, /maxChars/],
    ['stage_brief', { maxChars: '500' }, /integer/],
    ['simulate_sequence', { actions: [] }, /actions/],
    ['simulate_sequence', { actions: ['Not A Champ'] }, /Unknown champion/],
    ['simulate_sequence', { actions: ["K'Sante"] }, /Fearless-locked/],
    ['simulate_sequence', { mode: 'invalid' }, /mode/],
    ['opponent_dossier', { team: 'blue' }, /team/],
    ['opponent_dossier', { banLimit: 0 }, /banLimit/],
  ] as const)('reports invalid %s arguments %j to Junie', (tool, args, reason) => {
    const reply = handleMcpRequest({ id: 42, method: 'tools/call', params: { name: 'draftbook_' + tool, arguments: args } });
    expect(reply).toMatchObject({ id: 42, result: { isError: true, content: [{ text: expect.stringMatching(reason) }] } });
  });

  it('simulates legal multi-step Fearless sequences and builds opponent & self-scout dossiers', () => {
    const proj = executeTool('draftbook_simulate_sequence', {}) as {
      steps: Array<{ slot: string; champ: string; delta: number }>;
      nextRecommendations: Array<{ champ: string }>;
      finalEdge: number;
    };
    expect(proj.steps).toHaveLength(2);
    expect(proj.steps[0].slot).toBe('BP4');
    expect(proj.nextRecommendations.length).toBeGreaterThan(0);

    const top1 = recommend(series, 1)[0].champ;
    const explicit = executeTool('draftbook_simulate_sequence', {
      actions: [champ(top1).name],
      mode: 'soft',
    }) as { mode: string; steps: Array<{ champ: string }> };
    expect(explicit.mode).toBe('soft');
    expect(explicit.steps).toHaveLength(1);
    expect(explicit.steps[0].champ).toBe(top1);

    const opp = executeTool('draftbook_opponent_dossier', {}) as {
      teamKey: string;
      roles: Array<{ role: string; openCoreCount: number }>;
      mostVulnerableRole: { role: string };
      topTargetBans: Array<{ champ: string }>;
    };
    expect(opp.teamKey).toBe('away');
    expect(opp.roles).toHaveLength(5);
    expect(opp.mostVulnerableRole.role).toBeTruthy();
    expect(opp.topTargetBans.length).toBeGreaterThan(0);

    const selfDossier = executeTool('draftbook_opponent_dossier', { team: 'home', banLimit: 3 }) as {
      teamKey: string;
      teamTag: string;
      topTargetBans: Array<{ champ: string }>;
    };
    expect(selfDossier.teamKey).toBe('home');
    expect(selfDossier.teamTag).toBe('C9');
    expect(selfDossier.topTargetBans.length).toBeLessThanOrEqual(3);
  });
});

describe('standalone Node stdio bundle', () => {
  const run = (input: string[]) => execFileSync(process.execPath, ['scripts/draftbook-mcp.mjs'], {
    input: input.join('\n') + '\n', encoding: 'utf8', timeout: 10000,
  }).trim().split('\n').map(line => JSON.parse(line));

  it('initializes, lists and calls all ten tools with the same results as the TypeScript server', () => {
    const requests = [
      { id: 1, method: 'initialize', params: null }, { method: 'notifications/initialized' },
      { id: 2, method: 'tools/list' },
      ...TOOLS.map(({ name }, i) => ({ id: i + 3, method: 'tools/call', params: { name, arguments: {} } })),
    ].map(req => ({ jsonrpc: '2.0', ...req }));
    const replies = run(requests.map(req => JSON.stringify(req)));
    expect(replies).toHaveLength(12);
    expect(replies).toEqual(requests.map(handleMcpRequest).filter(Boolean));
    for (const reply of replies.slice(2)) expect(reply.result.isError).toBe(false);
  }, 15000);

  it('recovers from malformed JSON, null params and locked names on the same stream', () => {
    const replies = run([
      '{broken', '{"id":1,"method":"tools/call","params":null}',
      ...[{ champB: "K'Sante" }, { champA: 'Lee Sin' }].map((args, i) => JSON.stringify({
        id: i + 2, method: 'tools/call', params: { name: 'draftbook_compare_branches', arguments: args },
      })),
      '{"id":4,"method":"tools/call","params":{"name":"draftbook_stage_brief","arguments":{"maxChars":500}}}',
    ]);
    expect(replies[0]).toEqual(PARSE_ERROR);
    expect(replies[1].result.isError).toBe(true);
    expect(replies[2].result.content[0].text).toMatch(/Fearless-locked/);
    expect(JSON.parse(replies[3].result.content[0].text).a.champ).toBe('leesin');
    expect(replies[4].result.content[0].text).toBe(brief({ maxChars: 500 }));
  });
});
