/**
 * Zero-dependency JSON-RPC 2.0 stdio MCP Server for DRAFTBOOK.
 * Each call starts from the same synthetic G3 BP4 position as ?demo=mid.
 * The GRID tool reads only the aggregate Proof snapshot.
 */
import * as readline from 'node:readline';
import { BACKTEST_PROOF } from '../data/backtestProof';
import { CHAMPIONS, champ } from '../data/champions';
import { demoMidSeries } from '../data/presets';
import { banSheet, compareLocks, opponentDossier, simulateSequence, stageBrief } from './coaching';
import { forecastCliff } from '../engine/cliff';
import { act, canAct, currentStep, setMode, teamOnSide } from '../engine/draft';
import { counterReplyTree } from '../engine/lookahead';
import { draftEdgeTrajectory, evaluate, recommend } from '../engine/macro';
import type { FearlessMode } from '../engine/types';

export const PROTOCOL_VERSION = '2024-11-05';
export const SERVER_INFO = { name: 'draftbook-mcp', version: '3.14.0' };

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
  {
    name: 'draftbook_ban_sheet',
    description: 'Rank legal pinch bans per phase at the next ban turns for the selected team. Includes comfort depth, entropy change and projected Tier-1 supply.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 8, default: 5, description: 'Maximum targets per phase.' },
        side: { type: 'string', enum: ['blue', 'red'], description: 'Current side of the banning team. Defaults to the team on the clock.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'draftbook_compare_branches',
    description: 'Compare two legal locks at the current slot. Deltas are B minus A. Project remaining slots with the top recommendation for G4/G5 comfort fallout.',
    inputSchema: {
      type: 'object',
      properties: {
        champA: { type: 'string', description: 'Champion ID or display name. Defaults to #1.' },
        champB: { type: 'string', description: 'Champion ID or display name. Defaults to #2.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'draftbook_stage_brief',
    description: 'Return paste-ready Discord Markdown with the active call, Turning Point, objective windows, pinch ban and Fearless alerts.',
    inputSchema: {
      type: 'object',
      properties: { maxChars: { type: 'integer', minimum: 500, maximum: 2000, default: 1900 } },
      additionalProperties: false,
    },
  },
  {
    name: 'draftbook_simulate_sequence',
    description: 'Replay and validate a sequence of 1-10 legal champion picks/bans from the active Fearless slot (defaults to a 3-step #1 projection), reporting step-by-step edge deltas, damage split, and next calls.',
    inputSchema: {
      type: 'object',
      properties: {
        actions: {
          type: 'array',
          minItems: 1,
          maxItems: 10,
          items: { type: 'string' },
          description: 'Champion IDs or display names to lock sequentially. Omit to simulate 3 top-ranked steps.',
        },
        mode: {
          type: 'string',
          enum: ['hard', 'soft', 'standard'],
          description: 'Optional Fearless ruleset override (hard, soft, or standard).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'draftbook_opponent_dossier',
    description: 'Return a full scouting dossier for the opponent (or own squad): per-role Signature/Comfort/Pocket depth, Fearless pool erosion, most vulnerable pinch-ban role, and top target bans.',
    inputSchema: {
      type: 'object',
      properties: {
        team: {
          type: 'string',
          enum: ['away', 'home'],
          default: 'away',
          description: 'away = opponent scouting dossier (default), home = Cloud9 self-scout.',
        },
        banLimit: {
          type: 'integer',
          minimum: 1,
          maximum: 8,
          default: 5,
        },
      },
      additionalProperties: false,
    },
  },
];

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Champion id from an id or display name ("leesin", "Lee Sin", "K'Sante"), or null. */
export function resolveChampion(input: string): string | null {
  const key = normalize(input);
  if (!key) return null;
  return CHAMPIONS.find((c) => c.id === key || normalize(c.name) === key)?.id ?? null;
}

function integerArg(args: Record<string, unknown>, key: string, min: number, max: number, fallback: number) {
  const value = args[key];
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${key} must be an integer from ${min} to ${max}.`);
  }
  return value;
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

  if (name === 'draftbook_ban_sheet') {
    const side = args.side === undefined ? currentStep(series.games[series.active])?.side : args.side;
    if (side !== 'blue' && side !== 'red') throw new Error('side must be blue or red.');
    return banSheet(series, side, integerArg(args, 'limit', 1, 8, 5));
  }

  if (name === 'draftbook_compare_branches') {
    const recs = recommend(series, 2);
    const candidate = (key: 'champA' | 'champB', rank: number) => {
      const input = args[key] === undefined ? recs[rank]?.champ : args[key];
      if (typeof input !== 'string' || !input.trim()) throw new Error(`${key} must be a champion ID or display name.`);
      const id = resolveChampion(input);
      if (!id) throw new Error(`Unknown champion "${input}".`);
      return id;
    };
    return compareLocks(series, candidate('champA', 0), candidate('champB', 1));
  }

  if (name === 'draftbook_stage_brief') {
    return stageBrief(series, integerArg(args, 'maxChars', 500, 2000, 1900));
  }

  if (name === 'draftbook_simulate_sequence') {
    const modeArg = args.mode;
    let mode: FearlessMode | undefined;
    if (modeArg !== undefined) {
      if (modeArg !== 'hard' && modeArg !== 'soft' && modeArg !== 'standard') {
        throw new Error('mode must be hard, soft, or standard.');
      }
      mode = modeArg;
    }
    let ids: string[];
    if (args.actions === undefined) {
      let probe = mode && mode !== series.mode ? setMode(series, mode) : series;
      ids = [];
      for (let i = 0; i < 2; i += 1) {
        const next = recommend(probe, 1)[0]?.champ;
        if (!next) break;
        ids.push(next);
        probe = act(probe, next);
      }
    } else {
      if (!Array.isArray(args.actions) || args.actions.length < 1 || args.actions.length > 10) {
        throw new Error('actions must be an array of 1 to 10 champion IDs or display names.');
      }
      ids = args.actions.map((raw, idx) => {
        if (typeof raw !== 'string' || !raw.trim()) {
          throw new Error(`actions[${idx}] must be a non-empty champion ID or display name.`);
        }
        const resolved = resolveChampion(raw);
        if (!resolved) throw new Error(`Unknown champion "${raw}" at actions[${idx}].`);
        return resolved;
      });
    }
    return simulateSequence(series, ids, mode);
  }

  if (name === 'draftbook_opponent_dossier') {
    const team = args.team === undefined ? 'away' : args.team;
    if (team !== 'away' && team !== 'home') throw new Error('team must be away or home.');
    return opponentDossier(series, team, integerArg(args, 'banLimit', 1, 8, 5));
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
        result: { content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }], isError: false },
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
