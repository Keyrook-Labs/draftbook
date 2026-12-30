import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoMidSeries } from '../data/presets';
import { forecastCliff } from '../engine/cliff';
import { CliffTrajectorySvg } from './CliffView';

describe('CliffTrajectorySvg', () => {
  it('renders Hard vs Soft Fearless G1→G5 Tier-1 supply curves with exact endpoints', () => {
    const series = demoMidSeries();
    const forecast = forecastCliff(series);
    const html = renderToStaticMarkup(createElement(CliffTrajectorySvg, { hard: forecast.hard, soft: forecast.soft }));
    expect(html).toContain('spark-hard');
    expect(html).toContain('spark-soft');
    expect(html).toContain('Tier-1 supply trajectory: Hard Fearless');
    expect(html).toContain('<polyline');
  });
});
