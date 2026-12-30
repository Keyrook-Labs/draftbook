import { CHAMPIONS, champ } from '../data/champions';
import { activeGame, currentStep, fearlessLocks, gameBans, seriesScore, teamOnSide, teamProfile } from './draft';
import { projectBranchDomino } from './fearlessDomino';
import { damageProfile, evaluate, pinchWatch, powerWindow, type SideEval } from './macro';
import { ROLES, type Series, type Side, type TeamKey } from './types';

/**
 * DRAFTBOOK Discord series brief: a short Markdown report for scrim channels and
 * series breaks. Pure and deterministic (no clock, no clipboard, no DOM).
 */

/** Discord's message limit for accounts without Nitro. */
export const DISCORD_LIMIT = 2000;

/**
 * Make imported or user-typed text safe to paste into Discord: one line, length
 * capped, no Markdown formatting and no @everyone / <@id> mentions.
 */
export function discordSafe(text: string, max = 40): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const short = flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
  return short.replace(/[\\`*_~|[\]]/g, '\\$&').replace(/[@<]/g, '$&\u200b');
}

const SIDE: Record<Side, { dot: string; name: string }> = {
  blue: { dot: '🔵', name: 'Blue' },
  red: { dot: '🔴', name: 'Red' },
};

const PHASE = { early: 'Early (≈0–14m)', mid: 'Mid (≈14–26m)', late: 'Late (≈26m+)' } as const;

export function formatDiscordBrief(series: Series): string {
  const g = activeGame(series);
  const step = currentStep(g);
  const ev = evaluate(series);
  const score = seriesScore(series);
  const tag = (t: TeamKey) => discordSafe(teamProfile(series, t).tag, 8);
  const locked = (t: TeamKey) => `${fearlessLocks(series, series.active, t).size}/${CHAMPIONS.length}`;
  const names = (ids: string[]) => ids.map((id) => champ(id).name).join(', ');

  const mode =
    series.mode === 'hard'
      ? `**Hard Fearless** · **${locked('home')} locked**`
      : series.mode === 'soft'
        ? `**Soft Fearless** · locked **${tag('home')} ${locked('home')}**, **${tag('away')} ${locked('away')}**`
        : `**Standard draft** · **${locked('home')} locked**`;
  const clock = step ? `${step.label}: ${tag(teamOnSide(g, step.side))} to ${step.kind}` : 'Draft locked 20/20';

  const lines = [
    `### ${discordSafe(series.title, 80)} · G${g.n} (Bo${series.format})`,
    `${mode} · Series ${tag('home')} ${score.home}–${score.away} ${tag('away')} · ${clock}`,
  ];

  const bans = gameBans(g);
  for (const side of ['blue', 'red'] as const) {
    const picks = ROLES.map((r) => {
      const id = g.roles[side][r];
      return `${r} ${id ? champ(id).name : '—'}`;
    });
    lines.push(
      `${SIDE[side].dot} **${SIDE[side].name} · ${discordSafe(teamProfile(series, teamOnSide(g, side)).name)}**`,
      `> Picks: ${picks.join(' · ')}`,
      `> Bans: ${names(bans[side]) || '—'}`,
    );
  }

  const watch = pinchWatch(series, 'away', 2);
  const scope = watch.horizon === 'live' ? `G${watch.game} bans` : watch.horizon === 'next' ? `prep for G${watch.game}` : 'no bans left in the series';
  lines.push(`**Pinch-ban alerts · ${tag('away')} · ${scope}**`);
  watch.alerts.forEach((a, i) => {
    const pool = a.left.length ? `${a.left.length} left: ${names(a.left)}` : 'pool empty, forced off-meta';
    lines.push(`${i + 1}. ${a.role} (${discordSafe(a.player, 24)}) · ${pool}`);
  });

  const sides: SideEval[] = [ev.blue, ev.red];
  const damage = sides.map((s) => {
    const d = damageProfile(s.picks);
    return `${tag(s.team)} ${d ? `${d.ad}% / ${d.ap}% / ${d.trueDmg}%` : 'no picks'}`;
  });
  lines.push('**Damage split (AD / AP / True)**', damage.join(' · '));

  const windows = sides.map((s, i) => {
    const w = powerWindow(s.curve, sides[1 - i].curve);
    if (!s.curve) return `${tag(s.team)} no picks`;
    if (!w) return `${tag(s.team)} no window`;
    return `${tag(s.team)} ${PHASE[w.phase]}${w.lead === null ? ' peak' : ` +${w.lead}`}`;
  });
  lines.push('**Power-spike window (game state)**', windows.join(' · '));

  const footer = series.away.source
    ? `-# ${tag('away')} pools from imported ${discordSafe(series.away.source.label)} · other data synthetic`
    : '-# Synthetic scrim data · not official Riot or GRID stats';

  if (series.branches.length > 0) {
    const branchLines = ['**Saved branches · Fearless Domino**'];
    for (const branch of series.branches.slice(0, 4)) {
      const domino = projectBranchDomino(series, branch);
      branchLines.push(`- ${discordSafe(branch.label, 32)} (G${branch.game}): ${domino.stagePacketNote}`);
    }
    const candidate = [...lines, ...branchLines, footer].join('\n');
    if (candidate.length <= DISCORD_LIMIT) {
      return candidate;
    }
  }

  lines.push(footer);
  return lines.join('\n');
}
