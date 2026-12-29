import { Braces, ChartNoAxesColumnIncreasing, Printer, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { BriefButton } from './components/BriefButton';
import { ChampionPool, type TileInfo } from './components/ChampionPool';
import { ConflictNotice } from './components/ConflictNotice';
import { SeriesBar } from './components/SeriesBar';
import { SideColumn } from './components/SideColumn';
import { Sheet } from './components/Sheet';
import { JsonModal, type ModalTab } from './components/JsonModal';
import { LinkNotice } from './components/LinkNotice';
import { ProofModal } from './components/ProofModal';
import { ShareButton } from './components/ShareButton';
import { SharedBadge } from './components/SharedBadge';
import { Workbench, type BenchTab } from './components/Workbench';
import { CHAMPIONS, champ } from './data/champions';
import { PRESETS, RIOT_LEGAL_NOTICE, SYNTHETIC_NOTICE } from './data/presets';
import { saveComparisonPair } from './engine/branchDiff';
import {
  act,
  canAct,
  currentStep,
  deleteBranch,
  fearlessLocks,
  laterUse,
  loadBranch,
  lockProvenance,
  other,
  placePick,
  priorPick,
  saveBranch,
  setActive,
  setFormat,
  setMode,
  setWinner,
  stepLabelOf,
  swapRoles,
  swapSides,
  teamOnSide,
  undo,
} from './engine/draft';
import { boardKey, resolveHighlight, type HighlightChoice } from './engine/highlight';
import { stageHotkey } from './engine/hotkeys';
import { forkCounterReply, type CounterReplyTree } from './engine/lookahead';
import { autoFill, depletionAlerts, evaluate, opponentFlexAlert, pinchBanTargets, poolStatus, recommend, recommendNextSlot, seriesAttrition, tacticalCallout } from './engine/macro';
import { applyScoutProfile, isSyntheticSource } from './engine/importer';
import { analyzePoolSurvival } from './engine/poolSurvival';
import { simRange } from './engine/seriesSim';
import type { Branch, FearlessMode, Role, Side } from './engine/types';
import { useSeries } from './state';

const GRID_COLS = 15;

/** Preset selector value while an imported log has replaced the preset's opponent. */
const IMPORTED = 'imported';

/** Controls that keep their own Enter. A draftable champion tile is the exception: Enter locks the highlight. */
const OWNS_ENTER = 'button:not(.tile.open), a[href], input, select, textarea, summary, [role="button"], [role="tab"]';

export function proofRequested(url: URL): boolean {
  return url.hash.split('?')[0] === '#/proof' || url.searchParams.get('proof') === '1';
}

export function proofAddress(href: string, open: boolean): string {
  const url = new URL(href);
  if (open) {
    url.searchParams.set('proof', '1');
  } else {
    url.searchParams.delete('proof');
    const [route, query] = url.hash.split('?');
    if (route === '#/proof') url.hash = query ? `?${query}` : '';
  }
  return url.href;
}

function useLocation() {
  const [href, setHref] = useState(() => window.location.href);
  useEffect(() => {
    const on = () => setHref(window.location.href);
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => {
      window.removeEventListener('hashchange', on);
      window.removeEventListener('popstate', on);
    };
  }, []);
  const setProof = (open: boolean) => {
    const next = proofAddress(window.location.href, open);
    window.history.replaceState(window.history.state, '', next);
    setHref(next);
  };
  return { url: new URL(href), setProof };
}

export default function App() {
  const { url, setProof } = useLocation();
  const proofOpen = proofRequested(url);
  const store = useSeries();
  return (
    <>
      {url.hash.startsWith('#/sheet') ? (
        <Sheet
          series={store.draft}
          preset={store.preset}
          flash={store.flash}
          toast={store.toast}
          note={store.sim ? `Your draft · the ${simRange(store.sim)} sim is not on this sheet` : undefined}
        />
      ) : (
        <Desk store={store} proofOpen={proofOpen} onProof={() => setProof(true)} />
      )}
      {store.linkError && <LinkNotice reason={store.linkError} onDismiss={store.dismissLinkError} />}
      {proofOpen && <ProofModal onClose={() => setProof(false)} />}
    </>
  );
}

function Desk({ store, proofOpen, onProof }: { store: ReturnType<typeof useSeries>; proofOpen: boolean; onProof: () => void }) {
  const { series, run, preset, loadPreset, toast, setSeries, replaceSeries, draft, sim, simulate, undoSim, flash, demo, shared, keepShared, hasSaved, conflict, dismissConflict } = store;
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<Role | null>(null);
  const [choice, setChoice] = useState<HighlightChoice | null>(null);
  const [tab, setTab] = useState<BenchTab>('coach');
  const [treeCandidate, setTreeCandidate] = useState<string | null>(null);
  const [swapSel, setSwapSel] = useState<{ side: Side; role: Role } | null>(null);
  /** The Import / Export tab that is open, if any. */
  const [modal, setModal] = useState<ModalTab | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const g = series.games[series.active];
  const step = currentStep(g);
  const actor = step ? teamOnSide(g, step.side) : 'home';
  const tagOf = useCallback((k: 'home' | 'away') => (k === 'home' ? series.home.tag : series.away.tag), [series.home.tag, series.away.tag]);

  // ── Derived engine views ──
  const ranking = useMemo(() => recommend(series, CHAMPIONS.length), [series]);
  const recs = useMemo(() => ranking.slice(0, 5), [ranking]);
  const survival = useMemo(() => analyzePoolSurvival(series, series.away), [series]);
  const ev = useMemo(() => evaluate(series), [series]);
  const alerts = useMemo(() => depletionAlerts(series), [series]);
  const homePools = useMemo(() => poolStatus(series, 'home'), [series]);
  const awayPools = useMemo(() => poolStatus(series, 'away'), [series]);
  const pinch = useMemo(() => pinchBanTargets(series, 'away', 6), [series]);
  const ranks = useMemo(() => new Map(recs.map((r, i) => [r.champ, i + 1])), [recs]);
  const attrition = useMemo(() => seriesAttrition(series), [series]);
  const callout = useCallback((id: string) => tacticalCallout(series, id), [series]);
  const flexAlert = useMemo(() => opponentFlexAlert(series, ranking), [series, ranking]);

  const tiles: TileInfo[] = useMemo(() => {
    const relevant = step?.kind === 'ban' ? other(actor) : actor;
    const locks = fearlessLocks(series, series.active, relevant);
    const q = query.trim().toLowerCase().replace(/[^a-z]/g, '');
    return CHAMPIONS.filter((c) => (!role || c.roles.includes(role)) && (!q || c.name.toLowerCase().replace(/[^a-z]/g, '').includes(q)))
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c): TileInfo => {
        if (g.actions.includes(c.id)) return { c, state: 'used', usedAs: stepLabelOf(g, c.id) ?? '' };
        const lock = locks.has(c.id) ? lockProvenance(series, series.active, relevant, c.id) : null;
        if (lock) return { c, state: 'locked', lock };
        const later = step?.kind === 'pick' ? laterUse(series, series.active, actor, c.id) : null;
        if (later) return { c, state: 'used', usedAs: `IN G${later.usedIn}`, note: `${c.name} — already ${later.kind === 'pick' ? 'picked' : 'banned'} in G${later.usedIn}, so G${g.n} cannot take it` };
        const pp = series.mode === 'soft' ? priorPick(series, series.active, c.id) : null;
        return { c, state: step ? 'open' : 'used', softLock: pp ?? undefined, usedAs: step ? undefined : '—' };
      });
  }, [series, g, step, actor, query, role]);

  const actionable = useMemo(() => tiles.filter((t) => t.state === 'open').map((t) => t.c.id), [tiles]);
  // Until the user picks a tile, preview the coach's #1 call, so Enter locks it.
  const board = boardKey(series);
  const hl = resolveHighlight({ board, legal: actionable, ranked: ranking, choice, searching: query.trim() !== '' });
  const setHl = useCallback((id: string) => setChoice({ board, champ: id }), [board]);
  const lockedCount = useMemo(() => fearlessLocks(series, series.active, actor).size, [series, actor]);
  const openCount = useMemo(() => CHAMPIONS.filter((c) => canAct(series, c.id).ok).length, [series]);

  const ghost = useMemo(() => {
    if (!step || step.kind !== 'pick' || !hl) return null;
    try {
      return { side: step.side, lineup: placePick(g.roles[step.side], hl) };
    } catch {
      return null;
    }
  }, [step, hl, g]);
  const banGhost = step?.kind === 'ban' && hl ? { side: step.side, id: hl } : null;

  // ── Commands ──
  const lock = useCallback(
    (id: string, note?: string) => {
      const ok = run((s) => act(s, id), note);
      if (ok) {
        setQuery('');
        setChoice(null);
      }
    },
    [run],
  );

  /** Lock coach recommendation `slot` (0 is #1): the stage hotkeys 1–5. */
  const lockCall = useCallback(
    (slot: number) => {
      const r = recs[slot];
      if (r && step) lock(r.champ, `${step.label} · ${champ(r.champ).name} (coach #${slot + 1}) · Z undoes`);
    },
    [recs, step, lock],
  );

  const onSimulate = useCallback(() => {
    if (!simulate()) return;
    setQuery('');
    setChoice(null);
    setSwapSel(null);
  }, [simulate]);

  /** Z and the Undo button take back a whole simulation, or else one draft step. */
  const undoLast = useCallback(() => {
    if (sim) undoSim();
    else run(undo);
  }, [sim, undoSim, run]);

  const stepNext = useCallback(() => {
    let msg = '';
    const ok = run((s) => {
      const rec = recommendNextSlot(s);
      if (!rec) return s;
      const label = currentStep(s.games[s.active])?.label ?? '';
      msg = `${label} · ${champ(rec.champ).name} (#1 ${rec.kind})`;
      return act(s, rec.champ);
    });
    if (ok && msg) {
      flash(msg);
      setChoice(null);
    }
  }, [run, flash]);

  const playOut = useCallback(() => {
    let n = 0;
    run((s) => {
      const next = autoFill(s);
      n = next.games[next.active].actions.length - s.games[s.active].actions.length;
      return next;
    });
    if (n > 0) {
      flash(`Played out ${n} slot${n === 1 ? '' : 's'} with #1 recommendations · Z steps back`);
      setChoice(null);
    }
  }, [run, flash]);

  const compareAlternate = useCallback((): [string, string] | null => {
    let pair: [string, string] | null = null;
    run((s) => {
      const r = saveComparisonPair(s);
      pair = [r.a, r.b];
      return r.series;
    }, 'Two plans saved · comparing A vs B');
    return pair;
  }, [run]);

  const forkReply = (tree: CounterReplyTree, rank: number): Branch | null => {
    if (sim) return null;
    let branch: Branch | null = null;
    const ok = run((s) => {
      const result = forkCounterReply(s, tree, rank);
      branch = result.series.branches.find((b) => b.id === result.id) ?? null;
      return result.series;
    }, '2-ply line saved in Branches & Plan');
    return ok ? branch : null;
  };

  /**
   * A mouse click must not leave focus on a button, or the next Enter would
   * re-run it instead of locking the highlight. Keyboard focus is unaffected.
   */
  const keepFocusOnClick = useCallback((e: MouseEvent) => {
    if (!(e.target as Element).closest('button:not(.proof-trigger, .tree-trigger, .tree-dialog button)')) return;
    e.preventDefault();
    const held = document.activeElement;
    if (held instanceof HTMLElement && held !== searchRef.current) held.blur();
  }, []);

  const onSwapPick = (side: Side) => (r: Role) => {
    if (!swapSel || swapSel.side !== side) return setSwapSel({ side, role: r });
    if (swapSel.role === r) return setSwapSel(null);
    run((s) => swapRoles(s, side, swapSel.role, r), `Flex swap: ${side} ${swapSel.role} ↔ ${r}`);
    setSwapSel(null);
  };

  // ── Keyboard-first controls ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const inSearch = t === searchRef.current;
      const typing = !inSearch && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
      if (modal || proofOpen || treeCandidate) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (typing) return;
      const onControl = !inSearch && t.closest(OWNS_ENTER) !== null;
      if (e.key === 'Enter') {
        // A focused control activates natively; a held key never drafts champion after champion.
        if (onControl || e.repeat) return;
        if (hl) {
          e.preventDefault();
          lock(hl);
        }
        return;
      }
      if (e.key === 'Escape') {
        setQuery('');
        setSwapSel(null);
        dismissConflict();
        searchRef.current?.blur();
        if (onControl) t.blur();
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!actionable.length) return;
        e.preventDefault();
        // Arrows move the highlight, so hand Enter back to the grid.
        if (onControl) t.blur();
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          const i = Math.max(0, actionable.indexOf(hl ?? ''));
          const d = e.key === 'ArrowRight' ? 1 : -1;
          setHl(actionable[(i + d + actionable.length) % actionable.length]);
        } else {
          // Move a full grid row, then settle on the nearest draftable tile.
          const ids = tiles.map((x) => x.c.id);
          const cur = Math.max(0, ids.indexOf(hl ?? ''));
          const dir = e.key === 'ArrowDown' ? 1 : -1;
          let j = cur + dir * GRID_COLS;
          if (j < 0 || j >= ids.length) return;
          while (j >= 0 && j < ids.length && tiles[j].state !== 'open') j += dir;
          if (j >= 0 && j < ids.length) setHl(ids[j]);
        }
        return;
      }
      // Stage shortcuts leave typing (the search box included) and browser modifiers alone.
      const hot = stageHotkey(e, { tag: t.tagName, editable: t.isContentEditable, modal: modal !== null });
      if (hot) {
        if (hot.action === 'tree') {
          const candidate = t.closest<HTMLElement>('[data-tree-candidate]')?.dataset.treeCandidate ?? hl;
          if (tab !== 'coach' || step?.kind !== 'pick' || actor !== 'home' || !recs.some((r) => r.champ === candidate)) return;
          e.preventDefault();
          setTreeCandidate(candidate);
          return;
        }
        e.preventDefault();
        if (hot.action === 'lock') lockCall(hot.slot);
        else if (hot.action === 'role') setRole(hot.role);
        else searchRef.current?.focus();
        return;
      }
      if (inSearch || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.toLowerCase() === 'z') {
        undoLast();
      } else if (e.key.toLowerCase() === 'n') {
        stepNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hl, setHl, actionable, tiles, lock, lockCall, undoLast, modal, proofOpen, stepNext, dismissConflict, treeCandidate, tab, step, actor, recs]);

  const canBanNow = !!step && step.kind === 'ban' && actor === 'home';
  const imported = series.away.source;

  return (
    <div className="desk" onMouseDown={keepFocusOnClick}>
      <header className="topbar">
        <div className="brand">
          <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M7 5h9a11 11 0 0 1 0 22H7z" fill="none" stroke="#C89B3C" strokeWidth="3" />
            <path d="M12.5 11v10" stroke="#00AEEF" strokeWidth="3" />
          </svg>
          <div>
            <div className="brand-word">DRAFTBOOK</div>
            <div className="brand-sub">Fearless draft desk</div>
          </div>
        </div>
        <span className="vsep" />
        <select className="preset" value={imported ? IMPORTED : preset} onChange={(e) => loadPreset(e.target.value)} aria-label="Series preset" title={series.subtitle}>
          {/* Names the opponent on the board; choosing any preset restores that preset. */}
          {imported && (
            <option value={IMPORTED} hidden>
              {series.home.tag} vs {series.away.name} · imported
            </option>
          )}
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        {sim ? (
          <span className="synthetic shared sim" title="Every unfinished game drafted with the coach's #1 picks and bans. A read-only preview: nothing here is saved, shared or exported.">
            Sim {simRange(sim)}
            <span>
              Not saved ·{' '}
              <button className="keep" onClick={undoSim} title="Return to your draft (Z)">
                Undo
              </button>
            </span>
          </span>
        ) : shared ? (
          <SharedBadge
            imported={!!series.away.source}
            dataNotice={series.away.source ? `${series.away.name} pools come from imported ${series.away.source.label}; other data is synthetic.` : SYNTHETIC_NOTICE}
            hasSaved={hasSaved}
            onKeep={keepShared}
          />
        ) : imported ? (
          <span
            className="synthetic"
            title={`${series.away.name} scouting profile parsed from a match log (${imported.label}). Cloud9 and draft state are unchanged.${isSyntheticSource(imported) ? ' All data is synthetic, not GRID or official match data.' : ''}`}
          >
            {isSyntheticSource(imported) ? 'Synthetic sample' : 'Imported'} · {imported.games} game{imported.games === 1 ? '' : 's'}
          </span>
        ) : (
          <span className="synthetic" title={demo ? `${SYNTHETIC_NOTICE} Opened with ?demo=mid: Game 3 auto-played through RP4; edits are not saved.` : SYNTHETIC_NOTICE}>
            {demo ? 'Synthetic demo · not saved' : 'Synthetic scrim data'}
          </span>
        )}
        <span className="spacer" />
        <span className="label seg-label">Fearless</span>
        <div className="seg" role="group" aria-label="Fearless mode">
          {(
            [
              ['hard', 'HARD'],
              ['soft', 'SOFT'],
              ['standard', 'STD'],
            ] as [FearlessMode, string][]
          ).map(([m, l]) => (
            <button key={m} aria-pressed={series.mode === m} className={m !== 'standard' ? 'gold' : ''} onClick={() => run((s) => setMode(s, m), `Fearless mode: ${l}`)} title={m === 'hard' ? 'Hard Fearless: champions picked earlier are locked for both teams' : m === 'soft' ? 'Soft Fearless: a team cannot re-pick its own earlier champions' : 'Standard draft: no lockouts'}>
              {l}
            </button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Series format">
          {([3, 5] as const).map((f) => (
            <button key={f} aria-pressed={series.format === f} onClick={() => run((s) => setFormat(s, f))} title={f === 3 ? 'Best of 3: only while Games 4 and 5 hold no draft or result' : 'Best of 5'}>
              BO{f}
            </button>
          ))}
        </div>
        <span className="vsep" />
        <div className="actions">
          <button className="tbtn" onClick={undoLast} disabled={!sim && g.actions.length === 0} title={sim ? 'Undo the simulation (Z)' : 'Undo last draft step (Z)'}>
            <Undo2 size={13} /> Undo <span className="kbd">Z</span>
          </button>
          <button className="tbtn" onClick={() => setModal('json')} title="Series JSON export/import, and match-log import (GRID JSON / Pro CSV)">
            <Braces size={13} /> JSON
          </button>
          <ShareButton series={draft} preset={preset} flash={flash} />
          <BriefButton series={draft} flash={flash} label="Discord Brief" />
          <button type="button" className="tbtn proof-trigger" onClick={onProof} aria-haspopup="dialog" title="Proof · 745-Series Backtest">
            <ChartNoAxesColumnIncreasing size={13} aria-hidden="true" /> Proof
          </button>
          <button className="tbtn primary" onClick={() => (window.location.hash = '#/sheet')} title="Open printable A4 stage sheet">
            <Printer size={13} /> Stage sheet
          </button>
        </div>
      </header>

      <main className="board">
        <SideColumn
          series={series}
          side="blue"
          pools={teamOnSide(g, 'blue') === 'home' ? homePools : awayPools}
          preview={ghost?.side === 'blue' ? ghost.lineup : null}
          banGhost={banGhost?.side === 'blue' ? banGhost.id : null}
          swapSel={swapSel?.side === 'blue' ? swapSel.role : null}
          onSwapPick={onSwapPick('blue')}
          onDropSwap={(a, b) => run((s) => swapRoles(s, 'blue', a, b), `Flex swap: blue ${a} ↔ ${b}`)}
        />
        <section className="center">
          <SeriesBar
            series={series}
            onSelect={(gi) => run((s) => setActive(s, gi))}
            onSwapSides={() => run(swapSides, 'Sides swapped')}
            onWinner={(w) => run((s) => setWinner(s, s.active, w))}
            onStep={stepNext}
            onPlayOut={playOut}
            sim={sim}
            onUndoSim={undoSim}
          />
          <ChampionPool
            tiles={tiles}
            query={query}
            setQuery={setQuery}
            role={role}
            setRole={setRole}
            hl={hl}
            setHl={setHl}
            onLock={lock}
            ranks={ranks}
            inputRef={searchRef}
            lockedCount={lockedCount}
            openCount={openCount}
            teamTag={tagOf}
            callout={callout}
          />
          <Workbench
            series={series}
            tab={tab}
            setTab={setTab}
            recs={recs}
            ev={ev}
            alerts={alerts}
            oppPools={awayPools}
            pinch={pinch}
            survival={survival}
            attrition={attrition}
            canBanNow={canBanNow}
            flexAlert={flexAlert}
            sim={sim}
            onSimulate={onSimulate}
            onUndoSim={undoSim}
            onLock={lock}
            highlight={hl}
            treeCandidate={treeCandidate}
            onTree={setTreeCandidate}
            onForkReply={forkReply}
            onSaveBranch={(label) => run((s) => saveBranch(s, label), 'Branch saved')}
            onLoadBranch={(id) => run((s) => loadBranch(s, id), 'Branch loaded')}
            onDeleteBranch={(id) => run((s) => deleteBranch(s, id))}
            onCompare={compareAlternate}
            onImportLog={() => setModal('match')}
            onNotes={(notes) => setSeries({ ...series, notes })}
          />
        </section>
        <SideColumn
          series={series}
          side="red"
          pools={teamOnSide(g, 'red') === 'home' ? homePools : awayPools}
          preview={ghost?.side === 'red' ? ghost.lineup : null}
          banGhost={banGhost?.side === 'red' ? banGhost.id : null}
          swapSel={swapSel?.side === 'red' ? swapSel.role : null}
          onSwapPick={onSwapPick('red')}
          onDropSwap={(a, b) => run((s) => swapRoles(s, 'red', a, b), `Flex swap: red ${a} ↔ ${b}`)}
        />
      </main>

      <footer className="legal-bar" aria-label="Legal notice">
        <span>{RIOT_LEGAL_NOTICE}</span>
      </footer>

      {modal && (
        <JsonModal
          series={draft}
          initialTab={modal}
          onClose={() => setModal(null)}
          onImport={(s) => {
            replaceSeries(s);
            setModal(null);
            flash('Series imported');
          }}
          onScout={(profile) => {
            const n = profile.source?.games ?? 0;
            const ok = run((s) => applyScoutProfile(s, profile), `${profile.tag}: ${n} game${n === 1 ? '' : 's'} parsed · pools, pinch bans and coach recomputed`);
            if (ok) {
              setModal(null);
              setTab('scout');
            }
          }}
          flash={flash}
        />
      )}
      {conflict && <ConflictNotice notice={conflict} onDismiss={dismissConflict} />}
      {toast && <div className={`toast${toast.err ? ' err' : ''}`} role="status">{toast.text}</div>}
    </div>
  );
}
