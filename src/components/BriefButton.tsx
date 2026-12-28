import { Check, ClipboardList } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatDiscordBrief } from '../engine/brief';
import type { Series } from '../engine/types';

const COPIED_MS = 1500;

interface Props {
  series: Series;
  flash: (text: string, err?: boolean) => void;
  /** The header bar is tight at 1280px and passes the short form. */
  label?: string;
}

export function BriefButton({ series, flash, label = 'Copy Discord Brief' }: Props) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(formatDiscordBrief(series));
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      flash('Clipboard blocked. Allow clipboard access and try again', true);
    }
  };

  return (
    <button
      className={`tbtn brief${copied ? ' copied' : ''}`}
      onClick={copy}
      title="Copy a Discord Markdown brief: fearless mode, picks and bans, pinch-ban alerts, damage split and power-spike window"
    >
      {copied ? <Check size={13} /> : <ClipboardList size={13} />}
      <span aria-live="polite">{copied ? 'Copied' : label}</span>
    </button>
  );
}
