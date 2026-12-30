import { describe, expect, it } from 'vitest';
import { handleMcpRequest, TOOLS } from './server';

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
});
