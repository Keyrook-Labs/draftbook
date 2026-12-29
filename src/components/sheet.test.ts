import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { champ } from '../data/champions';
import { buildPreset } from '../data/presets';
import { gamePicks } from '../engine/draft';
import { Sheet } from './Sheet';

/** The stage sheet as printed text. Kept outside `src/engine/`, which stays React-free. */
function printed(id: string) {
  const series = buildPreset(id);
  const html = renderToStaticMarkup(createElement(Sheet, { series, preset: id, flash: () => {}, toast: null }));
  const text = html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
  return { series, text };
}

describe('stage sheet: Silver Scrapes Game 5', () => {
  it('prints all 40 locks, the decider header, the pinch bans and the pool table', () => {
    const { series, text } = printed('c9-vs-icl-bo5-g5');
    const locked = series.games.slice(0, 4).flatMap((g) => [...gamePicks(g).blue, ...gamePicks(g).red]);
    expect(locked).toHaveLength(40);
    for (const id of locked) expect(text).toContain(champ(id).name);
    for (const line of ['Cloud9 vs Ironclad', 'Hard Fearless · Bo5', 'C9 2–2 ICL', 'Game 5 · C9 Blue', 'Locked for C9 40/71', '40 locked', 'BP1: C9 to pick', 'Pinch bans · G5', 'Pool break: Cinder (MID)', 'Bo5 pool survival · G5', 'CRITICAL · 0', 'CRITICAL · 1']) {
      expect(text).toContain(line);
    }
  });

  it('calls the Season 2026 objective windows for both comps', () => {
    const { text } = printed('c9-vs-apx-bo5');
    for (const row of ['Grubs 8:00 · set 7:45', '2-Drake · Herald 15:00', 'Baron 20:00+', 'Side 1-3-1', 'sets 8:00 grubs at 7:45', 'Baron setup at 20:00']) {
      expect(text).toContain(row);
    }
  });
});
