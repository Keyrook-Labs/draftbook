import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { champ } from '../data/champions';
import { buildPreset, demoMidSeries } from '../data/presets';
import { gamePicks, setActive, undo } from '../engine/draft';
import { counterReplyTree, forkCounterReply } from '../engine/lookahead';
import { autoFill } from '../engine/macro';
import type { Series } from '../engine/types';
import { Sheet } from './Sheet';

/** The stage sheet as printed text. Kept outside `src/engine/`, which stays React-free. */
function printed(id: string, series: Series = buildPreset(id)) {
  const html = renderToStaticMarkup(createElement(Sheet, { series, preset: id, flash: () => {}, toast: null }));
  const text = html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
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

describe('stage sheet: 2-ply counter-reply and fearless pinch', () => {
  const apex = 'c9-vs-apx-bo5';

  it('prints the board’s top lock, both enemy slots, the allied answer and the G4/G5 pinch alerts', () => {
    const { text } = printed(apex);
    for (const call of [
      '2-Ply Counter-Reply & Next-Game Fearless Pinch',
      'Lock · C9 BP1 Alistar (SUP)',
      'Opponent Top Reply · APX RP1 Maokai (JGL) + RP2 Aurora (MID)',
      'Our Counter-Answer BP2 Gragas (TOP)',
      'G4 Pinch Alert APX loses Aurora (MID)',
      'G5 Pinch Alert APX loses Aurora (MID)',
    ]) expect(text).toContain(call);
    expect(text).not.toContain('Saved Branch Domino');
  });

  it('prints a saved branch’s domino against the unchanged live board', () => {
    const base = buildPreset(apex);
    const tree = counterReplyTree(base, 'alistar')!;
    const { series } = forkCounterReply(base, tree, 1);
    const { text } = printed(apex, series);
    expect(text).toContain('Lock · C9 BP1 Alistar (SUP)');
    expect(text).toContain('Saved Branch Domino G3 2-Ply Alistar R1 · G4 · 24 locked · APX −2 / C9 −2');
    expect(text).toContain('step 6/20');
  });

  it('shows the closing enemy pick without inventing an allied counter-answer', () => {
    const { text } = printed(apex, demoMidSeries());
    expect(text).toContain('Opponent Top Reply · APX RP5 Jax (TOP) Our Counter-Answer Draft closes');
    expect(text).toContain('G4 Pinch Alert APX loses Renekton (TOP)');
  });

  it('prints the G5 pinch from our final G4 pick even when the draft has no reply slot', () => {
    const series = undo(autoFill(setActive(buildPreset(apex), 3)));
    const { text } = printed(apex, series);
    expect(text).toContain('Lock · C9 RP5');
    expect(text).toContain('Opponent Top Reply · APX Draft closes Our Counter-Answer —');
    expect(text).toContain('G5 Pinch Alert');
  });

  it('handles a final-game forecast and a board still in bans', () => {
    const decider = printed('c9-vs-icl-bo5-g5').text;
    expect(decider).toContain('Fearless carryover G5 is the final game');
    expect(decider).not.toContain('G5 Pinch Alert');
    const bans = printed('sandbox-bo5').text;
    expect(bans).toContain('Forecast available on a legal C9 pick turn.');
    expect(bans).not.toContain('Opponent Top Reply');
  });
});
