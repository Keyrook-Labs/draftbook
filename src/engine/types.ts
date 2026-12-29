// Core domain types for DRAFTBOOK. Everything here is plain serialisable data
// so that a whole series can be round-tripped through JSON.

export type Role = 'TOP' | 'JGL' | 'MID' | 'BOT' | 'SUP';
export const ROLES: readonly Role[] = ['TOP', 'JGL', 'MID', 'BOT', 'SUP'] as const;
export const ROLE_NAMES: Record<Role, string> = {
  TOP: 'Top',
  JGL: 'Jungle',
  MID: 'Mid',
  BOT: 'Bot',
  SUP: 'Support',
};

export type Side = 'blue' | 'red';
export type TeamKey = 'home' | 'away';
export type FearlessMode = 'hard' | 'soft' | 'standard';
export type ActionKind = 'ban' | 'pick';

export type DamageType = 'AD' | 'AP' | 'MIX' | 'UTIL';
export type CompTag =
  | 'Engage'
  | 'Frontline'
  | 'Poke'
  | 'Pick'
  | 'Hypercarry'
  | 'Waveclear'
  | 'Splitpush'
  | 'Peel';

/**
 * Comp strength by game state. The minute marks are approximate windows for the
 * spike model, not turret-plate timers: plates are permanent since Patch 26.1.
 */
export interface Spikes {
  /** Early game, about 0-14 min. */
  early: number;
  /** Mid game, about 14-26 min. */
  mid: number;
  /** Late game, about 26 min on. */
  late: number;
}

export interface Champion {
  id: string;
  name: string;
  /** Short label for compact tiles. */
  short: string;
  /** First entry is the primary role, the rest are flex roles. */
  roles: Role[];
  damage: DamageType;
  /** Estimated share of damage dealt as true damage, 0-1. */
  trueShare: number;
  tags: CompTag[];
  spikes: Spikes;
  /** Voidgrubs / Herald priority contribution, 0-100. */
  grubs: number;
  /** Dragon-stack contribution, 0-100. */
  drake: number;
  /** Meta tier in the curated patch snapshot. */
  tier: 1 | 2 | 3;
  synergies: string[];
  /** Champions this champion is strong into. */
  counters: string[];
}

export interface DraftStep {
  index: number;
  side: Side;
  kind: ActionKind;
  label: string;
  phase: 'Ban Phase 1' | 'Pick Phase 1' | 'Ban Phase 2' | 'Pick Phase 2';
}

export type PoolTier = 'Signature' | 'Comfort' | 'Pocket';

export interface PoolEntry {
  champ: string;
  tier: PoolTier;
  games: number;
  winRate: number;
}

export interface Player {
  handle: string;
  role: Role;
  pool: PoolEntry[];
}

export interface BanTendency {
  champ: string;
  rate: number;
}

export type MacroMetricKey = 'grubsPrio' | 'firstDrakePrio' | 'laneSwap' | 'jgPathTop' | 'heraldToTower';

export interface MacroDNA {
  /** % of games contesting first Voidgrubs spawn. */
  grubsPrio: number;
  /** % of games taking first dragon. */
  firstDrakePrio: number;
  /** % of games with a lane swap in the first 4 minutes. */
  laneSwap: number;
  /** % of jungle starts pathing towards the top side. */
  jgPathTop: number;
  /** % of Herald takes converted into a first tower within 90s. */
  heraldToTower: number;
  /** Objective fields left blank in every imported game (displayed as — instead of 0%). */
  missing?: MacroMetricKey[];
  notes: string[];
}

export interface TeamProfile {
  key: TeamKey;
  name: string;
  tag: string;
  roster: Player[];
  bans: { blue: BanTendency[]; red: BanTendency[] };
  macro: MacroDNA;
  /** Set when the profile was built from imported match data instead of a preset. */
  source?: { kind: 'pro-csv' | 'grid-json'; games: number; label: string };
}

export type RoleMap = Partial<Record<Role, string>>;

/**
 * The picking side's roles as a pick found them, keyed by draft step index.
 * Recorded only when a coach's role move means the draft alone cannot give them
 * back, so that Undo can.
 */
export type RolesBefore = Record<number, RoleMap>;

export interface GameDraft {
  n: number;
  blueTeam: TeamKey;
  /** Champion ids in tournament draft order. length === current step index. */
  actions: string[];
  roles: { blue: RoleMap; red: RoleMap };
  winner: TeamKey | null;
  rolesBefore?: RolesBefore;
}

export interface Branch {
  id: string;
  label: string;
  game: number;
  blueTeam: TeamKey;
  actions: string[];
  roles: { blue: RoleMap; red: RoleMap };
  rolesBefore?: RolesBefore;
}

export interface Series {
  version: 1;
  id: string;
  title: string;
  subtitle: string;
  format: 3 | 5;
  mode: FearlessMode;
  home: TeamProfile;
  away: TeamProfile;
  games: GameDraft[];
  active: number;
  branches: Branch[];
  notes: string;
}
