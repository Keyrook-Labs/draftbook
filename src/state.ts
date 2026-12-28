import { useCallback, useEffect, useRef, useState } from 'react';
import { buildPreset, PRESETS } from './data/presets';
import { fromJSON, toJSON } from './engine/draft';
import type { Series } from './engine/types';

const KEY = 'draftbook.series.v1';
const PRESET_KEY = 'draftbook.preset.v1';

export function loadStored(): { series: Series; preset: string } {
  const preset = localStorage.getItem(PRESET_KEY) ?? PRESETS[0].id;
  const raw = localStorage.getItem(KEY);
  if (raw) {
    try {
      return { series: fromJSON(raw), preset };
    } catch {
      /* fall through to preset */
    }
  }
  return { series: buildPreset(preset), preset };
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
    localStorage.setItem(KEY, toJSON(series));
  }, [series]);
  useEffect(() => {
    localStorage.setItem(PRESET_KEY, preset);
  }, [preset]);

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

  return { series, setSeries, run, preset, loadPreset, toast, flash };
}
