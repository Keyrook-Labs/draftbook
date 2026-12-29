import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buildPreset } from '../data/presets';
import { SAMPLE_GRID_JSON, SAMPLE_PRO_CSV, applyScoutProfile, importMatchData } from '../engine/importer';
import { depletionAlerts, evaluate, pinchBanTargets, poolStatus, recommend, seriesAttrition } from '../engine/macro';
import { analyzePoolSurvival } from '../engine/poolSurvival';
import type { Series } from '../engine/types';
import { Sheet } from './Sheet';
import { Workbench } from './Workbench';

const noop = () => {};
const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

const scoutTab = (series: Series) =>
  renderToStaticMarkup(
    createElement(Workbench, {
      series,
      tab: 'scout',
      setTab: noop,
      recs: recommend(series, 5),
      ev: evaluate(series),
      alerts: depletionAlerts(series),
      oppPools: poolStatus(series, 'away'),
      pinch: pinchBanTargets(series, 'away', 6),
      survival: analyzePoolSurvival(series, series.away),
      attrition: seriesAttrition(series),
      canBanNow: false,
      flexAlert: null,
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

const sheet = (series: Series) => renderToStaticMarkup(createElement(Sheet, { series, preset: 'c9-vs-apx-bo5', flash: noop, toast: null }));

describe('imported match log on the desk and the stage sheet', () => {
  const apex = buildPreset('c9-vs-apx-bo5');
  const load = (log: string) => applyScoutProfile(apex, importMatchData(log).profile);

  it('always offers Import Match Log on the Scout tab, and no badge for a preset opponent', () => {
    for (const html of [scoutTab(apex), scoutTab(load(SAMPLE_PRO_CSV))]) expect(html.match(/Import Match Log<\/button>/g)).toHaveLength(1);
    for (const html of [scoutTab(apex), sheet(apex)]) expect(html).not.toContain('DATA-DRIVEN');
    expect(text(sheet(apex))).toContain('not GRID or official match data');
  });

  it.each([
    [SAMPLE_PRO_CSV, 12, 'synthetic Pro CSV'],
    [SAMPLE_GRID_JSON, 5, 'synthetic GRID JSON'],
  ])('badges both views with the games parsed and keeps the synthetic disclosure (%#)', (log, games, kind) => {
    const series = load(log);
    const badge = `DATA-DRIVEN · ${games} games parsed`;
    for (const html of [scoutTab(series), sheet(series)]) expect(text(html)).toContain(badge);
    // Match logs carry no jungle start side, so the figure is labelled as a proxy.
    expect(text(scoutTab(series))).toContain('Top-side path (grubs proxy)');
    expect(text(sheet(series))).toContain('Top-side path (proxy)');
    expect(text(scoutTab(apex))).toContain('Jungle path start top-side');
    expect(text(sheet(apex))).not.toContain('(proxy)');
    expect(text(sheet(series))).toContain(`${series.away.tag} pools from imported ${kind} · ${games} games. Other data is synthetic, not official Riot or GRID stats.`);
  });
});
