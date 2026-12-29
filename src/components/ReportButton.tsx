import { FileDown } from 'lucide-react';
import { buildSeriesReport } from '../engine/seriesReport';
import type { Series } from '../engine/types';
import { downloadTextFile } from './download';

interface Props {
  series: Series;
  flash: (text: string, err?: boolean) => void;
}

/** Downloads the series as a Markdown coaching report. */
export function ReportButton({ series, flash }: Props) {
  const save = () => {
    try {
      const { filename, markdown } = buildSeriesReport(series);
      downloadTextFile(filename, markdown);
      flash(`Report saved: ${filename}`);
    } catch (e) {
      flash(`Report not saved: ${(e as Error).message}`, true);
    }
  };

  return (
    <button className="tbtn" onClick={save} title="Download a Markdown coaching report: every draft with flex notes, the Tier-1 cliff, pinch bans and your gameplan">
      <FileDown size={13} />
      Export Report (.md)
    </button>
  );
}
