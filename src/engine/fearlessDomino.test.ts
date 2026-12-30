import { describe, expect, it } from 'vitest';
import { buildPreset } from '../data/presets';
import { DISCORD_LIMIT, formatDiscordBrief } from './brief';
import { act, saveBranch, setActive } from './draft';
import { projectBranchDomino, projectFearlessDomino } from './fearlessDomino';
import { formatSeriesReport } from './seriesReport';
import { ROLES, type Player, type Role } from './types';

const apex = () => buildPreset('c9-vs-apx-bo5');

function pool(role: Role, ids: string[], pockets: string[] = []): Player {
  return {
    handle: role, role,
    pool: [
      ...ids.map((champ, i) => ({ champ, tier: i === 0 ? 'Signature' as const : 'Comfort' as const, games: 3, winRate: 50 })),
      ...pockets.map((champ) => ({ champ, tier: 'Pocket' as const, games: 1, winRate: 50 })),
    ],
  };
}

describe('Hard Fearless Bo5 domino', () => {
  it('compares unique locks and counts Tier-1 Signature and Comfort burns on both teams', () => {
    const series = apex();
    series.away = { ...series.away, roster: [
      pool('MID', ['aurora', 'hwei', 'orianna', 'viktor']),
      pool('TOP', ['aurora', 'rumble', 'jax']),
      pool('SUP', ['nautilus', 'rakan'], ['maokai']),
    ] };
    series.home = { ...series.home, roster: [
      pool('TOP', ['rumble', 'maokai']),
      pool('MID', ['aurora', 'azir', 'hwei']),
    ] };
    const before = structuredClone(series);
    const baseline = projectFearlessDomino(series, []);
    const result = projectFearlessDomino(series, ['aurora', 'maokai', 'aurora', 'orianna', 'viktor']);
    expect(baseline.totalLockedAfter).toBe(20);
    expect(result.totalLockedAfter).toBe(23);
    expect(result.enemyComfortBurned).toEqual([{ champion: 'aurora', role: 'TOP' }, { champion: 'aurora', role: 'MID' }]);
    expect(result.allyComfortBurned).toEqual([{ champion: 'maokai', role: 'TOP' }, { champion: 'aurora', role: 'MID' }]);
    expect(result.roleShifts.enemy.map((r) => r.role)).toEqual(ROLES);
    expect(result.roleShifts.ally.map((r) => r.role)).toEqual(ROLES);
    expect(result.roleShifts.enemy).toContainEqual({ role: 'MID', beforeComfort: 2, afterComfort: 1, status: 'CRITICAL', newlyCritical: true });
    expect(result.roleShifts.enemy).toContainEqual({ role: 'TOP', beforeComfort: 3, afterComfort: 2, status: 'TIGHT', newlyCritical: false });
    expect(baseline.roleShifts.enemy[0]).toMatchObject({ afterComfort: 3, status: 'SAFE' });
    expect(result.roleShifts.ally[0]).toMatchObject({ beforeComfort: 2, afterComfort: 1, newlyCritical: true });
    expect(result.headline).toBe('G4 DOMINO · APX MID → CRITICAL (1 left) · Burns Aurora');
    expect(result.stagePacketNote).toBe('G4 · 23 locked · APX −2 / C9 −2 · CRITICAL APX MID 1, C9 TOP 1');
    expect(series).toEqual(before);
  });

  it('replaces the live picks for a saved branch in its own game and leaves bans out', () => {
    const base = apex();
    const saved = saveBranch(act(base, 'aurora'), 'Mid flex').branches[0];
    const live = setActive(act(base, 'alistar'), 3);
    const result = projectBranchDomino(live, saved);
    expect(result.nextGame).toBe(4);
    expect(result.totalLockedAfter).toBe(21);
    expect(result.enemyComfortBurned).toEqual([{ champion: 'aurora', role: 'MID' }]);
    expect(result.allyComfortBurned).toEqual([]);
    expect(result.roleShifts.enemy.find((r) => r.role === 'SUP')).toMatchObject({ beforeComfort: 0, afterComfort: 1, newlyCritical: false });
    expect(projectFearlessDomino(setActive(live, 2), ['aurora']).totalLockedAfter).toBe(22);
  });

  it('does not call an already critical lane newly critical when its last option burns', () => {
    const result = projectFearlessDomino(apex(), ['alistar']);
    expect(result.roleShifts.enemy.find((r) => r.role === 'SUP')).toMatchObject({
      beforeComfort: 1, afterComfort: 0, status: 'CRITICAL', newlyCritical: false,
    });
    expect(result.headline).toBe('G4 DOMINO · Burns Alistar');
  });

  it('reports no new comfort burns for the live snapshot or an off-pool pick', () => {
    const live = saveBranch(act(apex(), 'alistar'), 'Live draft');
    const [snapshot] = live.branches;
    const unchanged = projectBranchDomino(live, snapshot);
    const offPool = projectFearlessDomino(live, ['jhin']);
    expect(unchanged.totalLockedAfter).toBe(21);
    expect(offPool.totalLockedAfter).toBe(22);
    for (const result of [unchanged, offPool]) {
      expect(result.enemyComfortBurned).toEqual([]);
      expect(result.allyComfortBurned).toEqual([]);
      expect(result.headline).toBe('G4 DOMINO · No new Tier-1 comfort burns');
      for (const role of [...result.roleShifts.enemy, ...result.roleShifts.ally]) {
        expect(role.afterComfort).toBe(role.beforeComfort);
        expect(role.newlyCritical).toBe(false);
      }
    }
  });

  it('projects the Bo5 horizon from G2 to G5, with no new carryover after the decider', () => {
    const clean = buildPreset('sandbox-bo5');
    expect(projectFearlessDomino(clean, ['aurora']).nextGame).toBe(2);
    expect(projectFearlessDomino(setActive(clean, 3), ['aurora']).nextGame).toBe(5);
    expect(projectFearlessDomino(buildPreset('c9-vs-icl-bo5-g5'), ['alistar'])).toMatchObject({
      nextGame: null, totalLockedAfter: 40, enemyComfortBurned: [], allyComfortBurned: [], headline: 'G5 is the final game',
    });
  });

  it('does not present Hard Fearless Bo5 lockouts in other modes or formats', () => {
    for (const series of [{ ...apex(), mode: 'soft' as const }, { ...apex(), mode: 'standard' as const }, buildPreset('c9-vs-vg5-bo3')]) {
      expect(projectFearlessDomino(series, ['aurora'])).toMatchObject({
        nextGame: null, totalLockedAfter: 0, enemyComfortBurned: [], allyComfortBurned: [], headline: 'Hard Fearless Bo5 only',
      });
    }
  });

  it('exports 2-Ply Counter-Reply & Saved Branch Domino into Markdown reports and Discord briefs (<2000 chars)', () => {
    const base = apex();
    const withBranches = saveBranch(saveBranch(act(base, 'aurora'), 'Aurora R1'), 'Alistar Pivot');
    const report = formatSeriesReport(withBranches);
    expect(report).toContain('## 2-Ply Counter-Reply & Fearless Domino');
    expect(report).toContain('| Saved Branch | Game | Next-Game Domino | APX Burns | C9 Burns |');
    expect(report).toContain('| Aurora R1 | G3 |');

    const brief = formatDiscordBrief(withBranches);
    expect(brief).toContain('**Saved branches · Fearless Domino**');
    expect(brief).toContain('- Aurora R1 (G3):');
    expect(brief.length).toBeLessThanOrEqual(DISCORD_LIMIT);

    // Base series without branches still includes 2-Ply forecast table in Export Report (.md).
    const baseReport = formatSeriesReport(base);
    expect(baseReport).toContain('## 2-Ply Counter-Reply & Fearless Domino');
    expect(baseReport).toContain('| Reply Line | APX Reply | C9 Answer | Edge Path | Next-Game Domino |');
  });
});
