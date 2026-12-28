import { useCallback, useEffect, useRef, useState } from 'react';
import { buildPreset, demoMidSeries, PRESETS } from './data/presets';
import { fromJSON, toJSON } from './engine/draft';
import type { Series } from './engine/types';

const KEY = 'draftbook.series.v1';
const PRESET_KEY = 'draftbook.preset.v1';

/** `?demo=mid` lands mid-way through Apex G3 for deterministic demos; it never touches saved state. */
export function demoParam(search = typeof window === 'undefined' ? '' : window.location.search): 'mid' | null {
  return new URLSearchParams(search).get('demo') === 'mid' ? 'mid' : null;
}

export function loadStored(): { series: Series; preset: string; demo: boolean } {
  if (demoParam()) return { series: demoMidSeries(), preset: PRESETS[0].id, demo: true };
  const preset = localStorage.getItem(PRESET_KEY) ?? PRESETS[0].id;
  const raw = localStorage.getItem(KEY);
  if (raw) {
    try {
      return { series: fromJSON(raw), preset, demo: false };
    } catch {
      /* fall through to preset */
    }
  }
  return { series: buildPreset(preset), preset, demo: false };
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
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!init.demo) localStorage.setItem(KEY, toJSON(series));
  }, [series, init.demo]);
  useEffect(() => {
    if (!init.demo) localStorage.setItem(PRESET_KEY, preset);
  }, [preset, init.demo]);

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
        flash((e as Error).message, true);
        return false;
      }
    },
    [flash],
  );

  const loadPreset = useCallback((id: string) => {
    setPreset(id);
    setSeries(buildPreset(id));
  }, []);

  return { series, setSeries, run, preset, loadPreset, toast, flash, demo: init.demo };
}
