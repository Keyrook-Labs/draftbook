import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CHAMPIONS, champ } from '../data/champions';
import { buildPreset, demoMidSeries } from '../data/presets';
import { saveComparisonPair } from '../engine/branchDiff';
import { act } from '../engine/draft';
import { depletionAlerts, evaluate, opponentFlexAlert, poolStatus, recommend, seriesAttrition } from '../engine/macro';
import { moveCost } from '../engine/poolCost';
import { analyzePoolSurvival } from '../engine/poolSurvival';
import type { Series } from '../engine/types';
import { Workbench } from './Workbench';

/** The Draft Coach tab as the desk renders it, split into its five cards. */
function coach(series: Series, tab: 'coach' | 'plan' = 'coach') {
  const ranking = recommend(series, CHAMPIONS.length);
  const noop = () => {};
  const html = renderToStaticMarkup(
    createElement(Workbench, {
      series,
      tab,
      setTab: noop,
      recs: ranking.slice(0, 5),
      ev: evaluate(series),
      alerts: depletionAlerts(series),
      oppPools: poolStatus(series, 'away'),
      pinch: [],
      survival: analyzePoolSurvival(series, series.away),
      attrition: seriesAttrition(series),
      canBanNow: false,
      flexAlert: opponentFlexAlert(series, ranking),
      sim: null,
      onSimulate: noop,
      onUndoSim: noop,
      onLock: noop,
      highlight: null,
      treeCandidate: null,
      onTree: noop,
      onForkReply: () => null,
      onSaveBranch: noop,
      onLoadBranch: noop,
      onDeleteBranch: noop,
      onNotes: noop,
      onCompare: () => null,
      onImportLog: noop,
    }),
  );
  const cards: string[] = html.match(/<button class="rec (?:lead|alt)".*?<\/button>/gs) ?? [];
  return { html, cards, ranking };
}

const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'");

describe('draft coach cards', () => {
  const apex = buildPreset('c9-vs-apx-bo5');
  const states: [string, Series][] = [
    ['?demo=mid, BP4', demoMidSeries()],
    ['Apex G3, BP1', apex],
    ['a ban turn', act(act(buildPreset('sandbox-bo5'), 'azir'), 'kalista')],
    ['Silver Scrapes, G5 BP1', buildPreset('c9-vs-icl-bo5-g5')],
  ];

  it.each(states)('%s: the #1 card lists every signed reason, and they add up to its score', (_, series) => {
    const { cards, ranking } = coach(series);
    const top = ranking[0];
    expect(cards).toHaveLength(5);
    expect(cards[0]).toContain(champ(top.champ).name.replace(/'/g, '&#x27;'));
    const shown = [...cards[0].matchAll(/<b class="(?:pos|neg)">([+-]?[\d.]+)<\/b>/g)].map((m) => Number(m[1]));
    expect(shown).toHaveLength(top.reasons.length);
    expect(Math.round(shown.reduce((a, b) => a + b, 0) * 10) / 10).toBe(top.score);
    for (const r of top.reasons) expect(text(cards[0])).toContain(r.label);
  });

  it('gives the alternates one leading reason each, so #1 has the room', () => {
    const { cards } = coach(demoMidSeries());
    expect(cards[0]).toContain('class="breakdown"');
    for (const card of cards.slice(1)) {
      expect(card).not.toContain('class="breakdown"');
      expect(card.match(/<b class="(?:pos|neg)">/g)).toHaveLength(1);
    }
  });

  it('puts each call’s next-game cost on its card, with today’s points apart when the two pull', () => {
    const series = demoMidSeries();
    const { cards, ranking } = coach(series);
    cards.forEach((card, i) => {
      const cost = moveCost(series, ranking[i])!;
      expect(text(card)).toContain(cost.badge);
      expect(text(card)).toContain(cost.us.hBefore === cost.us.hAfter ? `H ${cost.us.hAfter}` : `H ${cost.us.hBefore}→${cost.us.hAfter}`);
      // The split shows only when a next-game line is in the score.
      if (cost.carry) expect(text(card)).toContain(`NOW ${cost.today > 0 ? '+' : ''}${cost.today}`);
      else expect(text(card)).not.toContain('NOW ');
    });
    expect(text(cards[0])).toContain('G4 COST');
  });

  it('labels the objective table with the Season 2026 clock', () => {
    const shown = text(coach(demoMidSeries()).html);
    for (const label of ['Season 2026', 'Voidgrubs8:00 · set 7:45', '2-DrakeHerald 15:00', 'Baron siege20:00+', 'Side lane1-3-1']) {
      expect(shown).toContain(label);
    }
  });

  it('shows one compact reply strip on each of the top three pick cards with the full forecast in its description', () => {
    const { cards } = coach(demoMidSeries());
    expect(cards).toHaveLength(5);
    for (const card of cards.slice(0, 3)) {
      expect(card.match(/class="rec-reply"/g)).toHaveLength(1);
      expect(text(card)).toMatch(/Reply .+ · Shield .+2-PLY [−+]\d+\.\d→[−+]\d+\.\d/);
      expect(card).toMatch(/aria-description="If locked → Opp likely answers: .+Assumes our BP5: .+Counter-threat: .+Shield ban: .+2-Ply Net Edge: /);
    }
    expect(cards.slice(3).join('')).not.toContain('rec-reply');
  });

  it('keeps reply strips out of ban cards', () => {
    expect(coach(buildPreset('sandbox-bo5')).html).not.toContain('rec-reply');
  });

  it('keeps tree controls beside the lock buttons and reserves one bounded dialog above the desk', () => {
    const { html, cards } = coach(demoMidSeries());
    expect(html.match(/class="tree-trigger"/g)).toHaveLength(5);
    expect(cards.every((card) => !card.includes('tree-trigger'))).toBe(true);
    expect(html).not.toContain('<dialog');
    const css = readFileSync(new URL('../styles/app.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.desk \{[^}]*min-width: 1280px; min-height: 800px;[^}]*overflow: hidden/);
    expect(css).toMatch(/\.tree-dialog \{[^}]*position: fixed;[^}]*max-height: calc\(100dvh - 32px\)/);
  });
});

describe('branch comparator ledger', () => {
  it('shows each line’s pool cost and entropy, the entropy gap and a verdict', () => {
    const pair = saveComparisonPair(demoMidSeries()).series;
    const shown = text(coach(pair, 'plan').html);
    expect(shown.match(/G4 COST C9 −\d/g)).toHaveLength(2);
    expect(shown.match(/POOL H \d+ · \d+/g)).toHaveLength(2);
    expect(shown).toMatch(/ΔH C9 [+−]?\d+ · APX [+−]?\d+/);
    expect(shown).toMatch(/(wins now|pools)/);
  });
});
