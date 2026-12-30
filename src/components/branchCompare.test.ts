// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CHAMPIONS } from '../data/champions';
import { buildPreset, demoMidSeries } from '../data/presets';
import { compareBranches, saveComparisonPair, saveLineBranch } from '../engine/branchDiff';
import { act, gamePicks, undo } from '../engine/draft';
import type { Series } from '../engine/types';
import { BranchCompare } from './BranchCompare';

function renderComparison(series: Series, [a, b] = series.branches) {
  const panel = document.createElement('div');
  panel.innerHTML = renderToStaticMarkup(createElement(BranchCompare, {
    series, a, b, onPick: () => {}, onLoad: () => {}, toggle: null,
  }));
  return panel;
}

function withSnapshots(live: Series, a: Series, b: Series) {
  const first = saveLineBranch(live, a, 'First line');
  return saveLineBranch(first.series, b, 'Second line').series;
}

describe('graphic branch comparison', () => {
  const { series } = saveComparisonPair(demoMidSeries());
  const [a, b] = series.branches;
  const home = compareBranches(a, b, series.away, series).teams[0];

  it('renders each branch’s exact three-way damage split with proportional segments', () => {
    const panel = renderComparison(series);
    const [left, right] = panel.querySelectorAll('.cmp-dmg-pair .bar');
    for (const [slot, bar, { ad, ap, trueDmg }] of [
      ['A', left, home.damage.a!], ['B', right, home.damage.b!],
    ] as const) {
      expect(bar.getAttribute('aria-label')).toBe(`Branch ${slot} damage: ${ad}% AD, ${ap}% AP, ${trueDmg}% True`);
      for (const [segment, value] of [['ph', ad], ['mg', ap], ['td', trueDmg]] as const) {
        const fill = bar.querySelector<HTMLElement>(`.${segment}`);
        expect(fill?.style.width).toBe(value ? `${value}%` : undefined);
      }
    }
    const [aLabel, bLabel] = panel.querySelectorAll('.cmp-dmg-values');
    expect(aLabel.textContent).toMatch(/A\d+ \/ \d+ \/ \d+/);
    expect(bLabel.textContent).toMatch(/B\d+ \/ \d+ \/ \d+/);
    expect(panel.querySelector('.cmp-dmg-pair .td')).not.toBeNull();
  });

  it('uses a common scale for signed phase deltas and reverses the directions when A and B swap', () => {
    const delta = home.spikes.delta!;
    const scale = Math.max(10, Math.abs(delta.early), Math.abs(delta.mid), Math.abs(delta.late));
    expect(Object.values(delta).some((v) => v < 0)).toBe(true);
    expect(Object.values(delta).some((v) => v > 0)).toBe(true);
    for (const [pair, direction] of [[[a, b], 1], [[b, a], -1]] as const) {
      const phases = renderComparison(series, [...pair]).querySelectorAll('.cmp-phase');
      ([['Early', delta.early], ['Mid', delta.mid], ['Late', delta.late]] as const).forEach(([phase, value], i) => {
        const signed = direction * value;
        const row = phases[i];
        expect(row.querySelector('small')?.textContent).toBe(phase);
        expect(row.classList.contains(signed > 0 ? 'up' : 'down')).toBe(signed !== 0);
        expect(row.querySelector('b')?.textContent).toBe(signed ? `${signed > 0 ? '+' : '−'}${Math.abs(signed)}` : '0');
        const fill = row.querySelector('i');
        if (signed) expect(parseFloat(fill!.style.width)).toBeCloseTo(Math.abs(signed) / scale * 50);
        else expect(fill).toBeNull();
      });
    }
  });

  it('distinguishes zero phase deltas from branches with no damage or spike data', () => {
    const mid = demoMidSeries();
    const unchanged = renderComparison(withSnapshots(mid, undo(mid), mid));
    expect([...unchanged.querySelectorAll('.cmp-phase b')].map((node) => node.textContent)).toEqual(['0', '0', '0']);
    expect(unchanged.querySelector('.cmp-phase-track i')).toBeNull();

    const bp1 = buildPreset('c9-vs-apx-bo5');
    const missing = renderComparison(withSnapshots(bp1, bp1, act(bp1, 'alistar')));
    expect(missing.querySelector('.cmp-dmg-pair .bar')?.getAttribute('aria-label')).toBe('Branch A damage: No damage data');
    expect(missing.querySelector('.cmp-dmg-pair .bar')?.children).toHaveLength(0);
    expect([...missing.querySelectorAll('.cmp-phase b')].map((node) => node.textContent)).toEqual(['—', '—', '—']);
    expect(missing.querySelector('.cmp-phase-track i')).toBeNull();
  });

  it('marks one and zero picks distinctly while keeping exact pool counts and provenance', () => {
    const { onlyA } = compareBranches(a, b, series.away, series).burns;
    const [locked] = gamePicks(series.games[0]).blue;
    const used = new Set([...series.games.slice(0, 2), a, b].flatMap((game) => {
      const picks = gamePicks(game);
      return [...picks.blue, ...picks.red];
    }));
    const openInBoth = CHAMPIONS.filter(({ id }) => !used.has(id)).slice(0, 6).map(({ id }) => id);
    const fixture = {
      ...series,
      home: {
        ...series.home,
        roster: series.home.roster.map((p) => p.role === 'TOP' || p.role === 'MID' ? {
          ...p,
          pool: (p.role === 'TOP' ? [locked, onlyA[0].champ] : [...openInBoth, onlyA[0].champ])
            .map((champ) => ({ ...p.pool[0], champ })),
        } : p),
      },
    };
    const panel = renderComparison(fixture);
    const rows = [...panel.querySelectorAll('.cmp-pools tbody tr')];
    const top = rows.find((row) => row.textContent?.startsWith('C9 TOP'))!;
    const [zero, one] = top.querySelectorAll<HTMLElement>('.cmp-comfort');
    expect(zero.classList.contains('empty')).toBe(true);
    expect(zero.textContent).toBe('0');
    expect(zero.querySelectorAll('i.open')).toHaveLength(0);
    expect(zero.closest('td')?.title).toBe('1 before this game, 0 after');
    expect(one.classList.contains('low')).toBe(true);
    expect(one.textContent).toBe('1');
    expect(one.querySelectorAll('i.open')).toHaveLength(1);

    const mid = rows.find((row) => row.textContent?.startsWith('C9 MID'))!;
    expect([...mid.querySelectorAll('.cmp-comfort b')].map((node) => node.textContent)).toEqual(['6', '7']);
    expect(mid.querySelectorAll('i.open')).toHaveLength(10);
  });
});
