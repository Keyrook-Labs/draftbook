import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildPreset, demoMidSeries, PRESETS } from './data/presets';
import { FearlessConflictError, fromJSON, toJSON } from './engine/draft';
import { lockTrail, revertSimulation, sameDrafts, simRange, simulateRemainingSeries, type SeriesSim } from './engine/seriesSim';
import { decodeShare, shareCodeFrom } from './engine/shareLink';
import type { Series } from './engine/types';

const KEY = 'draftbook.series.v1';
const PRESET_KEY = 'draftbook.preset.v1';

/** `?demo=mid` lands mid-way through Apex G3 for deterministic demos; it never touches saved state. */
export function demoParam(search = typeof window === 'undefined' ? '' : window.location.search): 'mid' | null {
  return new URLSearchParams(search).get('demo') === 'mid' ? 'mid' : null;
}

interface Boot {
  series: Series;
  preset: string;
  demo: boolean;
  /** Opened from a share link: shown, but not saved over this browser's own series until asked. */
  shared: boolean;
  /** Why a share link in the URL was not opened. */
  linkError: string | null;
}

export function loadStored(): Boot {
  const code = shareCodeFrom(window.location.search, window.location.hash);
  let linkError: string | null = null;
  if (code !== null) {
    const link = decodeShare(code);
    if (link.ok) return { series: link.series, preset: link.preset, demo: false, shared: true, linkError };
    linkError = link.reason;
  }
  const rest = { shared: false, linkError };
  if (demoParam()) return { series: demoMidSeries(), preset: PRESETS[0].id, demo: true, ...rest };
  const preset = localStorage.getItem(PRESET_KEY) ?? PRESETS[0].id;
  const raw = localStorage.getItem(KEY);
  if (raw) {
    try {
      return { series: fromJSON(raw), preset, demo: false, ...rest };
    } catch {
      /* fall through to preset */
    }
  }
  return { series: buildPreset(preset), preset, demo: false, ...rest };
}

/** The current URL with its share code in the query, where it survives `#/sheet`, or removed. */
function withShareCode(href: string, code: string | null): string {
  const url = new URL(href);
  url.hash = url.hash.split('?')[0];
  if (code === null) url.searchParams.delete('s');
  else url.searchParams.set('s', code);
  return url.href;
}

export interface Toast {
  text: string;
  err?: boolean;
}

/** "20 → 30 → 40 → 50 champions locked", per team under Soft. */
function lockSummary(sim: SeriesSim): string {
  if (sim.series.mode === 'standard') return 'Standard draft locks nothing';
  const team = sim.series.mode === 'soft' ? `${sim.series.home.tag} ` : '';
  return `${team}${lockTrail(sim).join(' → ')} champions locked`;
}

/** Series state with persistence and a flash-message channel for engine errors. */
export function useSeries() {
  const [init] = useState(loadStored);
  const [series, setSeries] = useState<Series>(init.series);
  /** A simulated series on the desk: a read-only preview until it is undone. */
  const [sim, setSim] = useState<SeriesSim | null>(null);
  const [preset, setPreset] = useState(init.preset);
  const [shared, setShared] = useState(init.shared);
  const [linkError, setLinkError] = useState(init.linkError);
  const [toast, setToast] = useState<Toast | null>(null);
  /** A refused mode switch or branch load. */
  const [conflict, setConflict] = useState<FearlessConflictError | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const persist = !init.demo && !shared;
  /** The coach's own series: what is saved, shared and exported, simulation or not. */
  const draft = useMemo(() => (sim ? revertSimulation(series, sim) : series), [series, sim]);

  useEffect(() => {
    if (persist) localStorage.setItem(KEY, toJSON(draft));
  }, [draft, persist]);
  useEffect(() => {
    if (persist) localStorage.setItem(PRESET_KEY, preset);
  }, [preset, persist]);

  useEffect(() => {
    // Keep a good link in the address bar as the permalink; drop a rejected one.
    const code = shareCodeFrom(window.location.search, window.location.hash);
    if (code !== null) window.history.replaceState(null, '', withShareCode(window.location.href, init.shared ? code : null));
    // A link pasted into this tab that differs only after the # does not reload the page by itself.
    const onHash = () => {
      if (new URLSearchParams(window.location.hash.split('?')[1] ?? '').has('s')) window.location.reload();
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [init.shared]);

  const flash = useCallback((text: string, err = false) => {
    setToast({ text, err });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  /** Apply a pure engine transform; DraftErrors become toasts instead of crashes. */
  const ref = useRef(series);
  ref.current = series;
  const simRef = useRef(sim);
  simRef.current = sim;
  const run = useCallback(
    (fn: (s: Series) => Series, ok?: string): boolean => {
      const readOnly = () => flash('Simulation is read-only · Z returns to your draft', true);
      try {
        const next = fn(ref.current);
        if (simRef.current && !sameDrafts(ref.current, next)) {
          readOnly();
          return false;
        }
        ref.current = next;
        setSeries(next);
        if (ok) flash(ok);
        return true;
      } catch (e) {
        if (e instanceof FearlessConflictError) {
          // A conflict with simulated drafts is not worth explaining: nothing can change them anyway.
          if (simRef.current) readOnly();
          else {
            // The notice replaces whatever else is floating over the desk.
            setToast(null);
            setLinkError(null);
            setConflict(e);
          }
        } else flash((e as Error).message, true);
        return false;
      }
    },
    [flash],
  );

  /** Put a different series on the desk, ending any simulation. */
  const replaceSeries = useCallback((next: Series) => {
    ref.current = next;
    simRef.current = null;
    setSeries(next);
    setSim(null);
  }, []);

  const loadPreset = useCallback(
    (id: string) => {
      setPreset(id);
      replaceSeries(buildPreset(id));
    },
    [replaceSeries],
  );

  /** Draft every unfinished game with the coach's #1 calls, as a preview. */
  const simulate = useCallback((): boolean => {
    if (simRef.current) return false;
    try {
      const next = simulateRemainingSeries(ref.current);
      if (!next.simulated.length) {
        flash('Every game is already drafted');
        return false;
      }
      ref.current = next.series;
      simRef.current = next;
      setSeries(next.series);
      setSim(next);
      flash(`Simulated ${simRange(next)} · ${lockSummary(next)} · Z undoes`);
      return true;
    } catch (e) {
      flash((e as Error).message, true);
      return false;
    }
  }, [flash]);

  /** Take the whole simulation back in one step. */
  const undoSim = useCallback(() => {
    const current = simRef.current;
    if (!current) return;
    const back = revertSimulation(ref.current, current);
    ref.current = back;
    simRef.current = null;
    setSeries(back);
    setSim(null);
    flash('Simulation undone · back on your draft');
  }, [flash]);

  /** Make a shared board this browser's saved series, replacing whatever was saved. */
  const keepShared = useCallback(() => {
    setShared(false);
    window.history.replaceState(null, '', withShareCode(window.location.href, null));
    flash('Saved in this browser');
  }, [flash]);

  const hasSaved = useCallback(() => localStorage.getItem(KEY) !== null, []);
  const dismissLinkError = useCallback(() => setLinkError(null), []);
  const dismissConflict = useCallback(() => setConflict(null), []);
  // The notice describes one board, so it goes once a draft or the mode changes.
  useEffect(() => setConflict(null), [series.games, series.mode]);

  return { series, setSeries, replaceSeries, draft, sim, simulate, undoSim, run, preset, loadPreset, toast, flash, demo: init.demo, shared, keepShared, hasSaved, linkError, dismissLinkError, conflict, dismissConflict };
}
