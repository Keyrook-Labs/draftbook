// @vitest-environment jsdom
import { act as render, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { champ } from '../data/champions';
import { buildPreset } from '../data/presets';
import { activeGame, fromJSON, saveBranch, toJSON } from '../engine/draft';
import { counterReplyTree } from '../engine/lookahead';
import { recommend } from '../engine/macro';
import type { Series } from '../engine/types';

const storageKey = 'draftbook.series.v1';
const preset = 'c9-vs-apx-bo5';
let root: Root;

const by = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const dialog = () => document.querySelector<HTMLDialogElement>('dialog.tree-dialog');
const saved = () => fromJSON(localStorage.getItem(storageKey)!);
const click = (selector: string) => render(() => by<HTMLButtonElement>(selector).click());
const key = (key: string, target: Element = document.body, mods: KeyboardEventInit = {}) =>
  render(() => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...mods })));

function mount(series: Series = buildPreset(preset)) {
  localStorage.setItem(storageKey, toJSON(series));
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  render(() => root.render(createElement(App)));
  return series;
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // jsdom has dialog markup. Chrome verification exercises the native modal behavior.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { value(this: HTMLDialogElement) { this.open = true; }, configurable: true },
    close: { value(this: HTMLDialogElement) { this.open = false; }, configurable: true },
  });
  window.history.replaceState(null, '', '/');
  localStorage.clear();
});

afterEach(() => {
  render(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('2-ply drilldown in the live desk', () => {
  it('opens from any card and drills into the selected reply without drafting it', () => {
    const series = mount();
    const fifth = recommend(series, 5)[4].champ;
    const expected = counterReplyTree(series, fifth)!;
    const triggers = document.querySelectorAll<HTMLButtonElement>('.tree-trigger');
    expect(triggers).toHaveLength(5);
    expect(dialog()).toBeNull();

    render(() => triggers[4].click());
    expect(dialog()?.open).toBe(true);
    expect(triggers[4].getAttribute('aria-expanded')).toBe('true');
    expect(by('.tree-root').textContent).toContain(champ(fifth).name);
    expect(document.querySelectorAll('.tree-option')).toHaveLength(2);
    expect(by('.tree-option:first-child').getAttribute('aria-pressed')).toBe('true');
    expect(by('.tree-ledger').textContent).toMatch(/G4.+G5/);

    click('.tree-option:nth-child(2)');
    expect(by('.tree-option:nth-child(2)').getAttribute('aria-pressed')).toBe('true');
    const answer = by('.tree-answer');
    expect(answer.getAttribute('aria-label')).toBe('G3 counter-answer for reply 2');
    expect(answer.textContent).toContain(champ(expected.lines[1].answer!.champ).name);
    expect(saved()).toEqual(series);
  });

  it('shows the resulting edge, signed swing and both teams’ core depth for each selected reply', () => {
    mount();
    click('.tree-trigger');
    expect(by('.tree-slot-context').textContent).toBe('2-pick reply vs 1-pick response');
    expect(Array.from(document.querySelectorAll('.tree-edge-stat'), (stat) => stat.textContent))
      .toEqual(['After reply −7.4', 'Resulting edge −7.9', 'Swing vs reply −0.5']);
    expect(Array.from(document.querySelectorAll('.tree-pool-row'), (row) => row.firstElementChild?.textContent)).toEqual(['G4', 'G5']);
    for (const row of document.querySelectorAll('.tree-pool-row')) {
      const [home, away] = Array.from(row.querySelectorAll('.tree-pool-team'));
      expect(home.textContent).toContain('H 55 → 46Δ−9');
      expect(away.textContent).toContain('H 58 → 32Δ−26');
      expect(Array.from(home.querySelectorAll<HTMLElement>('.tree-entropy-meter i'), (bar) => bar.style.width)).toEqual(['55%', '46%']);
      expect(Array.from(away.querySelectorAll<HTMLElement>('.tree-entropy-meter i'), (bar) => bar.style.width)).toEqual(['58%', '32%']);
      for (const impact of [home, away]) {
        const segments = impact.querySelector('.pool-segments')!;
        const open = segments.querySelectorAll('.open').length;
        expect(segments.querySelectorAll('.locked')).toHaveLength(2);
        expect(segments.getAttribute('aria-label')).toBe(`${open} of ${open + 2} core picks remain, 2 newly locked`);
      }
    }

    click('.tree-option:nth-child(2)');
    expect(Array.from(document.querySelectorAll('.tree-edge-stat'), (stat) => stat.textContent))
      .toEqual(['After reply −6.8', 'Resulting edge −7.1', 'Swing vs reply −0.3']);
    click('.tree-close');
    click('.rec-card:nth-child(4) .tree-trigger');
    expect(Array.from(document.querySelectorAll('.tree-edge-stat'), (stat) => stat.textContent))
      .toEqual(['After reply −5.3', 'Resulting edge +0.1', 'Swing vs reply +5.4']);
    expect(by('.tree-edge-stat.is-swing b').className).toBe('pos');
  });

  it('supports T on the default highlight, focused alternates, and Escape without leaking draft hotkeys', () => {
    const series = mount();
    key('t');
    expect(by('.tree-root').textContent).toContain(champ(recommend(series, 1)[0].champ).name);
    key('1', by('.tree-option'));
    key('Enter', by('.tree-body'));
    expect(saved()).toEqual(series);
    render(() => dialog()!.dispatchEvent(new Event('cancel', { cancelable: true })));
    expect(dialog()).toBeNull();

    const second = by<HTMLButtonElement>('.rec-card:nth-child(2) > .rec');
    second.focus();
    key('t', second);
    expect(by('.tree-root').textContent).toContain(champ(recommend(series, 2)[1].champ).name);
    click('.tree-close');
    expect(dialog()).toBeNull();

    const search = by('input');
    key('t', search);
    key('t', document.body, { ctrlKey: true });
    key('t', document.body, { repeat: true });
    expect(dialog()).toBeNull();
  });

  it('forks the selected line once, then opens the same-game comparator after a second fork', () => {
    const series = mount();
    const tree = counterReplyTree(series, recommend(series, 1)[0].champ)!;
    const exact = (index: number) => {
      const line = tree.lines[index];
      return [...tree.start.actions, tree.lock.champ, ...tree.followThrough.map((move) => move.champ),
        ...line.replies.map((move) => move.champ), ...line.bridge.map((move) => move.champ), line.answer!.champ];
    };

    click('.tree-trigger');
    click('.tree-option:nth-child(2)');
    click('.tree-footer button');
    expect(dialog()).toBeNull();
    expect(by('.bench-tabs [role="tab"][aria-selected="true"]').textContent).toContain('Branches & Plan');
    expect(by('.branch .bl').textContent).toContain('R2');
    const first = saved();
    expect(first.branches).toHaveLength(1);
    expect(first.branches[0].actions).toEqual(exact(1));
    expect(first.games).toEqual(series.games);

    click('.bench-tabs [role="tab"]:first-child');
    click('.tree-trigger');
    click('.tree-footer button');
    const second = saved();
    expect(second.branches).toHaveLength(2);
    expect(second.branches[1].actions).toEqual(exact(0));
    expect(second.games).toEqual(series.games);
    expect(by<HTMLSelectElement>('select[aria-label="Branch A"]').value).toBe(first.branches[0].id);
    expect(by<HTMLSelectElement>('select[aria-label="Branch B"]').value).toBe(second.branches[1].id);
    expect(by('.cmp').textContent).toMatch(/G4 COST.+POOL H.+ΔH/);
  });

  it('keeps the current slot intact when all four branch slots are occupied', () => {
    let series = buildPreset(preset);
    for (let i = 0; i < 4; i++) series = saveBranch(series, `Existing ${i}`);
    mount(series);
    click('.tree-trigger');
    expect(by<HTMLButtonElement>('.tree-footer button').disabled).toBe(true);
    expect(by('.tree-footer').textContent).toContain('Branches are full');
    click('.tree-footer button');
    expect(saved()).toEqual(series);
    expect(dialog()?.open).toBe(true);
  });

  it('handles the last reply in G3 and hides controls on ban turns', () => {
    window.history.replaceState(null, '', '/?demo=mid');
    mount();
    key('t');
    expect(by('.tree-answer').textContent).toContain('Enemy reply closes the draft');
    expect(by('.tree-edge-stat.is-swing').textContent).toBe('Swing vs reply 0.0');
    expect(document.querySelector('.tree-slot-context')).toBeNull();
    expect(by('.tree-ledger').textContent).toMatch(/G4.+G5/);
    click('.tree-close');
    expect(activeGame(saved()).actions).toHaveLength(6);
    const presetSelect = by<HTMLSelectElement>('select[aria-label="Series preset"]');
    render(() => {
      presetSelect.value = 'sandbox-bo5';
      presetSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    key('t');
    expect(document.querySelector('.tree-trigger')).toBeNull();
    expect(dialog()).toBeNull();
  });
});
