import { Copy, Download, Upload, X } from 'lucide-react';
import { useState } from 'react';
import { fromJSON, toJSON } from '../engine/draft';
import type { Series } from '../engine/types';

interface Props {
  series: Series;
  onClose: () => void;
  onImport: (s: Series) => void;
  flash: (text: string, err?: boolean) => void;
}

export function JsonModal({ series, onClose, onImport, flash }: Props) {
  const [text, setText] = useState(() => toJSON(series));
  const [error, setError] = useState<string | null>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      flash('Series JSON copied');
    } catch {
      flash('Clipboard blocked — select the text and copy manually', true);
    }
  };

  const download = () => {
    const blob = new Blob([text], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${series.id}.draftbook.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const apply = () => {
    try {
      onImport(fromJSON(text));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Series JSON">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2>Series JSON</h2>
          <button className="tbtn" onClick={onClose} aria-label="Close">
            <X size={13} />
          </button>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          Share prep between head coach, assistant and analysts. Imports are replayed through the draft engine, so an illegal Fearless state is rejected.
        </p>
        <textarea
          className="field"
          value={text}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          aria-label="Series JSON"
        />
        {error && <div className="flag">{error}</div>}
        <div className="row">
          <button className="tbtn" onClick={copy}>
            <Copy size={12} /> Copy
          </button>
          <button className="tbtn" onClick={download}>
            <Download size={12} /> Download
          </button>
          <button className="tbtn primary" onClick={apply}>
            <Upload size={12} /> Import
          </button>
        </div>
      </div>
    </div>
  );
}
