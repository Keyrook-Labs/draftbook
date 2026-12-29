import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPreset } from '../data/presets';
import { JsonModal } from './JsonModal';
import { Sheet } from './Sheet';
import { downloadTextFile } from './download';

/** The browser side of Export Report: the download itself, and both places that offer it. */
function fakeBrowser(click: () => void = () => {}) {
  const events: string[] = [];
  const link = {
    href: '',
    download: '',
    click: () => {
      events.push(`click ${link.download} ${link.href}`);
      click();
    },
    remove: () => events.push('remove'),
  };
  vi.stubGlobal('document', { createElement: (tag: string) => (events.push(`create ${tag}`), link), body: { appendChild: () => events.push('append') } });
  const blobs: Blob[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => (blobs.push(b as Blob), 'blob:report'));
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => void events.push(`revoke ${url}`));
  return { events, blobs };
}

describe('report download helper', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('saves one UTF-8 Markdown file under the given name, then removes the link and frees the URL', async () => {
    vi.useFakeTimers();
    const { events, blobs } = fakeBrowser();
    downloadTextFile('draftbook-a-vs-b-report.md', '# Report — é');
    expect(events).toEqual(['create a', 'append', 'click draftbook-a-vs-b-report.md blob:report', 'remove']);
    vi.runAllTimers();
    expect(events.at(-1)).toBe('revoke blob:report');
    expect(blobs.map((b) => b.type)).toEqual(['text/markdown;charset=utf-8']);
    expect(await blobs[0].text()).toBe('# Report — é');
  });

  it('cleans up even when the click throws', () => {
    vi.useFakeTimers();
    const { events } = fakeBrowser(() => {
      throw new Error('blocked');
    });
    expect(() => downloadTextFile('r.md', 'x')).toThrow('blocked');
    vi.runAllTimers();
    expect(events.slice(-2)).toEqual(['remove', 'revoke blob:report']);
  });
});

describe('Export Report (.md) wiring', () => {
  const series = buildPreset('c9-vs-apx-bo5');
  const noop = () => {};

  it('is offered on the stage sheet and in the Import / Export dialog', () => {
    const sheet = renderToStaticMarkup(createElement(Sheet, { series, preset: 'c9-vs-apx-bo5', flash: noop, toast: null }));
    const modal = renderToStaticMarkup(createElement(JsonModal, { series, onClose: noop, onImport: noop, onScout: noop, flash: noop }));
    for (const html of [sheet, modal]) expect(html.match(/Export Report \(\.md\)/g)).toHaveLength(1);
  });
});
