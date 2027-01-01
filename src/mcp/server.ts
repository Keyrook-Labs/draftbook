/**
 * Zero-dependency JSON-RPC 2.0 stdio MCP Server for DRAFTBOOK.
 * Exposes Hard/Soft Fearless draft recommendations, 2-ply counter-reply trees,
 * G1→G5 Tier-1 cliff forecasts, and the 745-series GRID walk-forward Proof
 * directly to JetBrains Junie & WebStorm AI Assistant.
 */
import * as readline from 'node:readline';
import { BACKTEST_PROOF } from '../data/backtestProof';
import { CHAMPIONS, champ } from '../data/champions';
import { demoMidSeries } from '../data/presets';
import { forecastCliff } from '../engine/cliff';
import { canAct, currentStep, teamOnSide } from '../engine/draft';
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

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Champion id from an id or display name ("leesin", "Lee Sin", "K'Sante"), or null. */
export function resolveChampion(input: string): string | null {
  const key = normalize(input);
  if (!key) return null;
  return CHAMPIONS.find((c) => c.id === key || normalize(c.name) === key)?.id ?? null;
}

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
    const game = series.games[series.active];
    const step = currentStep(game);
    if (!step || step.kind !== 'pick' || teamOnSide(game, step.side) !== 'home') {
      throw new Error(`2-ply tree needs a ${series.home.tag} pick slot; active G${game.n} slot is ${step?.label ?? 'complete'}.`);
    }
    const asked = typeof args.champion === 'string' && args.champion.trim() ? args.champion : null;
    const targetId = asked === null ? recommend(series, 1)[0]?.champ : resolveChampion(asked);
    if (!targetId) throw new Error(asked === null ? `No legal candidate available for ${step.label}.` : `Unknown champion "${asked}".`);
    const check = canAct(series, targetId);
    if (!check.ok) throw new Error(`${check.reason} — cannot lock at G${game.n} ${step.label}.`);
    const tree = counterReplyTree(series, targetId);
    if (!tree) throw new Error(`No 2-ply tree for ${champ(targetId).name} at ${step.label}.`);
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

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export const PARSE_ERROR = { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } } as const;

export function handleMcpRequest(msg: unknown): Record<string, unknown> | null {
  // A bare value or array is not a request; answer it instead of throwing, so no client waits forever.
  if (!isRecord(msg)) return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } };
  const method = typeof msg.method === 'string' ? msg.method : undefined;
  const id = typeof msg.id === 'string' || typeof msg.id === 'number' ? msg.id : null;
  // `params: null` (or an array) is sent by some clients; treat it as no params.
  const params = isRecord(msg.params) ? msg.params : {};
  if (method?.startsWith('notifications/')) return null;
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
    const toolArgs = isRecord(params.arguments) ? params.arguments : {};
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
    let msg: unknown;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      process.stdout.write(`${JSON.stringify(PARSE_ERROR)}\n`);
      return;
    }
    const resp = handleMcpRequest(msg);
    if (resp) process.stdout.write(`${JSON.stringify(resp)}\n`);
  });
}

if (typeof process !== 'undefined' && process.argv[1]?.endsWith('draftbook-mcp.mjs')) {
  startStdioServer();
}
