import { Copy, Database, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { champ } from '../data/champions';
import { fromJSON, toJSON } from '../engine/draft';
import { CSV_COLUMNS, SAMPLE_GRID_JSON, SAMPLE_PRO_CSV, importMatchData, type ImportResult } from '../engine/importer';
import type { Series, TeamProfile } from '../engine/types';
import { RoleCrest } from './Glyphs';
import { ReportButton } from './ReportButton';

export type ModalTab = 'json' | 'match';

interface Props {
  series: Series;
  initialTab?: ModalTab;
  onClose: () => void;
  onImport: (s: Series) => void;
  onScout: (profile: TeamProfile) => void;
  flash: (text: string, err?: boolean) => void;
}

export function JsonModal({ series, initialTab = 'json', onClose, onImport, onScout, flash }: Props) {
  const [tab, setTab] = useState<ModalTab>(initialTab);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Import / Export">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2>Import / Export</h2>
          <button className="tbtn" onClick={onClose} aria-label="Close">
            <X size={13} />
          </button>
        </div>
        <div className="mtabs" role="tablist">
          <button className="btab" role="tab" aria-selected={tab === 'json'} onClick={() => setTab('json')}>
            Series JSON
          </button>
          <button className="btab" role="tab" aria-selected={tab === 'match'} onClick={() => setTab('match')}>
            Import Match Data (GRID JSON / Pro CSV)
          </button>
        </div>
        {tab === 'json' ? <SeriesJson series={series} onImport={onImport} flash={flash} /> : <MatchImport series={series} onScout={onScout} />}
      </div>
    </div>
  );
}

function SeriesJson({ series, onImport, flash }: Pick<Props, 'series' | 'onImport' | 'flash'>) {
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
    <>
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
        {/* Exports the series on the desk, not any unimported edits in the box above. */}
        <span className="report-slot">
          <ReportButton series={series} flash={flash} />
        </span>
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
    </>
  );
}

function MatchImport({ series, onScout }: Pick<Props, 'series' | 'onScout'>) {
  const [text, setText] = useState('');
  const parsed = useMemo((): { ok: ImportResult } | { err: string } | null => {
    if (!text.trim()) return null;
    try {
      return { ok: importMatchData(text) };
    } catch (e) {
      return { err: (e as Error).message };
    }
  }, [text]);
  const res = parsed && 'ok' in parsed ? parsed.ok : null;

  return (
    <>
      <p className="muted" style={{ margin: 0 }}>
        Paste the scouted team&apos;s match log. One CSV row per game: <code className="code">{CSV_COLUMNS.join(',')}</code>, picks in TOP|JGL|MID|BOT|SUP order (optionally <code className="code">Handle:Champion</code>). GRID-style JSON follows games → teams → players → character, with bans from draftActions. Parsing runs locally and replaces {series.away.tag} as the opponent; draft state is untouched.
      </p>
      <div className="imp">
        <div className="imp-in">
          <div className="row" style={{ justifyContent: 'flex-start' }}>
            <button className="tbtn" onClick={() => setText(SAMPLE_PRO_CSV)}>
              <FileSpreadsheet size={12} /> Load sample Pro CSV
            </button>
            <button className="tbtn" onClick={() => setText(SAMPLE_GRID_JSON)}>
              <Database size={12} /> Load sample GRID JSON
            </button>
          </div>
          <textarea
            className="field"
            value={text}
            spellCheck={false}
            onChange={(e) => setText(e.target.value)}
            wrap="off"
            placeholder={'# team: Team Name (TAG)\n' + CSV_COLUMNS.join(',') + '\nG1,blue,Cloud9,Top:K\'Sante|Jgl:Vi|Mid:Azir|Bot:Kai\'Sa|Sup:Rell,Orianna|Sejuani|Ashe,1,0,1,0,1'}
            aria-label="Match data"
          />
        </div>
        <Preview parsed={parsed} />
      </div>
      <div className="row">
        <span className="muted imp-foot">
          {res ? `${res.format === 'pro-csv' ? 'Pro CSV' : 'GRID JSON'} · ${res.games.length} games · ${res.warnings.length} warning${res.warnings.length === 1 ? '' : 's'}` : 'Samples are synthetic: fictional team and handles.'}
        </span>
        <button className="tbtn primary" disabled={!res} onClick={() => res && onScout(res.profile)}>
          <Upload size={12} /> Load as opponent scouting profile
        </button>
      </div>
    </>
  );
}

function Preview({ parsed }: { parsed: { ok: ImportResult } | { err: string } | null }) {
  if (!parsed) return <div className="imp-out empty">Paste data or load a sample to preview the scouting profile.</div>;
  if ('err' in parsed) return <div className="imp-out"><div className="flag" role="alert">{parsed.err}</div></div>;
  const { profile: p, wins, losses, warnings } = parsed.ok;
  const m = p.macro;
  return (
    <div className="imp-out" aria-label="Scouting profile preview">
      <div className="imp-team">
        <b>{p.name}</b> <span className="mono muted">{p.tag} · {wins}–{losses}</span>
      </div>
      <table className="imp-pool">
        <tbody>
          {p.roster.map((pl) => (
            <tr key={pl.role}>
              <td className="rl">
                <RoleCrest role={pl.role} size={10} /> {pl.role}
              </td>
              <td className="hd">{pl.handle}</td>
              <td>
                {pl.pool.slice(0, 3).map((e) => (
                  <span key={e.champ} className={`chip${e.tier === 'Signature' ? ' sig' : ''}`} title={`${champ(e.champ).name} · ${e.tier} · ${e.games} games · ${e.winRate}% WR`}>
                    <i>{e.tier[0]}</i>
                    {champ(e.champ).short}
                  </span>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="imp-bans">
        {(['blue', 'red'] as const).map((s) => (
          <div key={s}>
            <span className={`label ${s === 'blue' ? 'c-blue' : 'c-red'}`}>P1 bans on {s}</span>
            {p.bans[s].slice(0, 3).map((b) => (
              <div key={b.champ} className="imp-kv">
                <span>{champ(b.champ).name}</span>
                <span className="mono">{b.rate}%</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="imp-dna mono">
        Grubs {m.grubsPrio}% · Drake {m.firstDrakePrio}% · Herald→T {m.heraldToTower}% · Swap {m.laneSwap}%
      </div>
      {warnings.length > 0 && (
        <div className="flag" title={warnings.join('\n')}>
          {warnings[0]}
          {warnings.length > 1 ? ` (+${warnings.length - 1} more)` : ''}
        </div>
      )}
    </div>
  );
}
