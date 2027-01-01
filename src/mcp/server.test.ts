import { describe, expect, it } from 'vitest';
import { champ } from '../data/champions';
import { demoMidSeries } from '../data/presets';
import { activeGame } from '../engine/draft';
import { handleMcpRequest, PARSE_ERROR, resolveChampion, TOOLS } from './server';

describe('DRAFTBOOK JetBrains Junie MCP Server', () => {
  it('initializes and advertises all 5 Fearless coaching tools', () => {
    const init = handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' }) as { result: { serverInfo: { name: string } } };
    expect(init.result.serverInfo.name).toBe('draftbook-mcp');
    const list = handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) as { result: { tools: typeof TOOLS } };
    expect(list.result.tools.map((t) => t.name)).toEqual([
      'draftbook_recommend_next',
      'draftbook_2ply_tree',
      'draftbook_fearless_cliff',
      'draftbook_grid_proof',
      'draftbook_edge_trajectory',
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
