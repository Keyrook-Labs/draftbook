/**
 * Zero-dependency JSON-RPC 2.0 stdio MCP Server for DRAFTBOOK.
 * Exposes Hard/Soft Fearless draft recommendations, 2-ply counter-reply trees,
 * G1→G5 Tier-1 cliff forecasts, and the 745-series GRID walk-forward Proof
 * directly to JetBrains Junie & WebStorm AI Assistant.
 */
import * as readline from 'node:readline';
import { BACKTEST_PROOF } from '../data/backtestProof';
import { champ } from '../data/champions';
import { demoMidSeries } from '../data/presets';
import { forecastCliff } from '../engine/cliff';
import { currentStep } from '../engine/draft';
import { counterReplyTree } from '../engine/lookahead';
import { draftEdgeTrajectory, evaluate, recommend } from '../engine/macro';

export const PROTOCOL_VERSION = '2024-11-05';
export const SERVER_INFO = { name: 'draftbook-mcp', version: '3.12.0' };

export const TOOLS = [
  {
    name: 'draftbook_recommend_next',
    description: 'Return the top ranked Fearless Draft recommendations for the active slot with signed score reasons and composite draft edge.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 8, default: 5 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'draftbook_2ply_tree',
    description: 'Expand a 2-ply counter-reply lookahead tree (Our Lock -> Opponent Top 2 Replies -> Our Cleanest Answer) with G4/G5 Fearless pool cost.',
    inputSchema: {
      type: 'object',
      properties: {
        champion: { type: 'string', description: 'Optional champion ID to evaluate; defaults to the #1 recommendation.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'draftbook_fearless_cliff',
    description: 'Forecast G1->G5 Tier-1 champion depletion across Hard Fearless and Soft Fearless for both squads.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'draftbook_grid_proof',
    description: 'Return the verified license-clean aggregate walk-forward backtest across 745 GRID LoL series (16,430 held-out picks).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'draftbook_edge_trajectory',
    description: 'Replay locked picks in the active game sequentially to return pick-by-pick composite edge trajectory and the exact Draft Turning Point.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

export function executeTool(name: string, args: Record<string, unknown> = {}): unknown {
  const series = demoMidSeries();
  if (name === 'draftbook_recommend_next') {
    const limit = Math.max(1, Math.min(8, Number(args.limit) || 5));
    const game = series.games[series.active];
    const step = currentStep(game);
    const recs = recommend(series, limit);
    return {
      game: game.n,
      mode: series.mode,
      slot: step?.label ?? 'complete',
      currentEdge: evaluate(series).edge,
      recommendations: recs.map((r) => ({
        champ: r.champ,
        name: champ(r.champ).name,
        role: r.role,
        score: r.score,
        reasons: r.reasons,
      })),
    };
  }

  if (name === 'draftbook_2ply_tree') {
    const recs = recommend(series, 3);
    const targetId = typeof args.champion === 'string' && args.champion.trim() ? args.champion.trim().toLowerCase() : recs[0]?.champ;
    if (!targetId) throw new Error('No legal candidate available for active slot.');
    const tree = counterReplyTree(series, targetId);
    return tree;
  }

  if (name === 'draftbook_fearless_cliff') {
    const f = forecastCliff(series);
    const summarize = (b: typeof f.hard) => ({
      firstCliff: b.first,
      totalsByGame: b.roles[0].cells.map((c, idx) => ({
        game: c.game,
        openTier1: b.roles.reduce((sum, r) => sum + (r.cells[idx]?.open.length ?? 0), 0),
      })),
    });
    return {
      mode: series.mode,
      hard: summarize(f.hard),
      softHome: summarize(f.soft),
      softAway: summarize(f.softOpp),
    };
  }

  if (name === 'draftbook_grid_proof') {
    return BACKTEST_PROOF;
  }

  if (name === 'draftbook_edge_trajectory') {
    const game = series.games[series.active];
    const traj = draftEdgeTrajectory(series);
    return {
      game: game.n,
      mode: series.mode,
      finalEdge: traj.finalEdge,
      turningPoint: traj.turningPoint
        ? { ...traj.turningPoint, name: champ(traj.turningPoint.champId).name }
        : null,
      points: traj.points.map((p) => ({ ...p, name: champ(p.champId).name })),
    };
  }

  throw new Error(`Unknown MCP tool: ${name}`);
}

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export function handleMcpRequest(msg: JsonRpcRequest): Record<string, unknown> | null {
  const { method, id = null, params = {} } = msg;
  if (method === 'notifications/initialized') return null;
  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: { protocolVersion: PROTOCOL_VERSION, capabilities: { tools: {} }, serverInfo: SERVER_INFO },
    };
  }
  if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
  if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
  if (method === 'tools/call') {
    const toolName = String(params.name ?? '');
    const toolArgs = (params.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<string, unknown>;
    try {
      const data = executeTool(toolName, toolArgs);
      return {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }], isError: false },
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: `Error: ${err instanceof Error ? err.message : String(err)}` }], isError: true },
      };
    }
  }
  if (id === null) return null;
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
}

export function startStdioServer(): void {
  process.stdout.on('error', () => {});
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.toLowerCase().startsWith('content-length:')) return;
    try {
      const resp = handleMcpRequest(JSON.parse(trimmed) as JsonRpcRequest);
      if (resp) process.stdout.write(`${JSON.stringify(resp)}\n`);
    } catch {
      // Ignore malformed trailing lines
    }
  });
}

if (typeof process !== 'undefined' && process.argv[1]?.endsWith('draftbook-mcp.mjs')) {
  startStdioServer();
}
