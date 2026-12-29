import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import App, { proofAddress, proofRequested } from '../App';
import { RIOT_LEGAL_NOTICE } from '../data/presets';
import { ProofModal } from './ProofModal';

const address = (relative = '') => `https://example.test/draftbook/${relative}`;

describe('walk-forward Proof modal', () => {
  const markup = renderToStaticMarkup(createElement(ProofModal, { onClose: () => {} }));

  it('renders aggregate tables, proportional SVG bars and the synthetic data disclosure', () => {
    expect(markup).toContain('aria-labelledby="proof-title"');
    expect(markup.match(/<table/g)).toHaveLength(3);
    expect([...markup.matchAll(/<rect width="([\d.]+)" height="6" class="fill"/g)].map((m) => Number(m[1]))).toEqual([
      65.8, 64.7, 56.3, 14.1, 48, 64.8, 39.9, 52.3, 63.1, 86.6,
    ]);
    for (const value of ['745-Series Backtest', '1,740 games', '16,430 scored picks', '65.1–66.5%', '+9.5 pp', '+16.8 pp', '48.0%', '100% synthetic rosters', 'official GRID data']) {
      expect(markup).toContain(value);
    }
    expect(markup).toContain('STL_DATA_DIR=../stl-hackathon-2026-grid-starter npm run grid:backtest');
    expect(markup).toContain('aria-label="Close Proof"');
    expect(markup).toContain('<kbd class="kbd">Esc</kbd>');
  });

  it.each(['#/proof', '?proof=1', '?demo=mid&proof=1#/sheet'])('accepts the %s deep link', (link) => {
    expect(proofRequested(new URL(address(link)))).toBe(true);
    expect(proofRequested(new URL(proofAddress(address(link), false)))).toBe(false);
  });

  it('preserves the share, demo and sheet route state across opens and closes', () => {
    const base = address('?s=example&demo=mid#/sheet');
    expect(proofAddress(proofAddress(base, true), false)).toBe(base);
    expect(proofAddress(address('?demo=mid#/proof?s=example'), false)).toBe(address('?demo=mid#?s=example'));
    expect(proofRequested(new URL(address('?proof=0#/proofread')))).toBe(false);
  });

  it('keeps Proof next to the Discord Brief and stage sheet, with the Riot footer on the deep-linked desk', () => {
    vi.stubGlobal('window', { location: new URL(address('?demo=mid#/proof')) });
    try {
      const desk = renderToStaticMarkup(createElement(App));
      const header = desk.slice(0, desk.indexOf('</header>')).replace(/<[^>]+>/g, '');
      expect(header).toMatch(/Discord Brief\s*Proof\s*Stage sheet/);
      expect(desk).toContain('aria-haspopup="dialog"');
      expect(desk).toContain('<footer class="legal-bar" aria-label="Legal notice">');
      for (const word of RIOT_LEGAL_NOTICE.split(/[.'’]/).filter((part) => part.length > 10)) expect(desk).toContain(word);
      expect(desk).toContain('<dialog');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps a fixed, bounded Proof window and in-card single-line replies in the 1280×800 frame', () => {
    const css = readFileSync(new URL('../styles/app.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.desk \{[^}]*min-width: 1280px; min-height: 800px;[^}]*grid-template-rows: 44px 1fr 18px;[^}]*overflow: hidden/);
    expect(css).toMatch(/\.proof-modal \{[^}]*position: fixed;[^}]*width: min\(880px, calc\(100vw - 32px\)\); max-height: calc\(100dvh - 48px\)/);
    expect(css).toMatch(/\.rec-reply \{[^}]*grid-column: 1 \/ -1;[^}]*white-space: nowrap/);
    expect(css).toMatch(/\.reply-line \{[^}]*min-width: 0;[^}]*overflow: hidden; text-overflow: ellipsis/);
  });
});
