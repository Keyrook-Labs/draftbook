import { useCallback, useEffect, useRef, useState } from 'react';
import { buildPreset, demoMidSeries, PRESETS } from './data/presets';
import { FearlessConflictError, fromJSON, toJSON } from './engine/draft';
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

/** Series state with persistence and a flash-message channel for engine errors. */
export function useSeries() {
  const [init] = useState(loadStored);
  const [series, setSeries] = useState<Series>(init.series);
  const [preset, setPreset] = useState(init.preset);
  const [shared, setShared] = useState(init.shared);
  const [linkError, setLinkError] = useState(init.linkError);
  const [toast, setToast] = useState<Toast | null>(null);
  /** A refused mode switch or branch load. */
  const [conflict, setConflict] = useState<FearlessConflictError | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const persist = !init.demo && !shared;

  useEffect(() => {
    if (persist) localStorage.setItem(KEY, toJSON(series));
  }, [series, persist]);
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
  const run = useCallback(
    (fn: (s: Series) => Series, ok?: string): boolean => {
      try {
        const next = fn(ref.current);
        ref.current = next;
        setSeries(next);
        if (ok) flash(ok);
        return true;
      } catch (e) {
        if (e instanceof FearlessConflictError) {
          // The notice replaces whatever else is floating over the desk.
          setToast(null);
          setLinkError(null);
          setConflict(e);
        } else flash((e as Error).message, true);
        return false;
      }
    },
    [flash],
  );

  const loadPreset = useCallback((id: string) => {
    setPreset(id);
    setSeries(buildPreset(id));
  }, []);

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

  return { series, setSeries, run, preset, loadPreset, toast, flash, demo: init.demo, shared, keepShared, hasSaved, linkError, dismissLinkError, conflict, dismissConflict };
}
