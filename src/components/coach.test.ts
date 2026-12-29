import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CHAMPIONS, champ } from '../data/champions';
import { buildPreset, demoMidSeries } from '../data/presets';
import { act } from '../engine/draft';
import { depletionAlerts, evaluate, opponentFlexAlert, poolStatus, recommend, seriesAttrition } from '../engine/macro';
import { analyzePoolSurvival } from '../engine/poolSurvival';
import type { Series } from '../engine/types';
import { Workbench } from './Workbench';

/** The Draft Coach tab as the desk renders it, split into its five cards. */
function coach(series: Series) {
  const ranking = recommend(series, CHAMPIONS.length);
  const noop = () => {};
  const html = renderToStaticMarkup(
    createElement(Workbench, {
      series,
      tab: 'coach',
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

  it('labels the objective table with the Season 2026 clock', () => {
    const shown = text(coach(demoMidSeries()).html);
    for (const label of ['Season 2026', 'Voidgrubs8:00 · set 7:45', '2-DrakeHerald 15:00', 'Baron siege20:00+', 'Side lane1-3-1']) {
      expect(shown).toContain(label);
    }
  });
});
