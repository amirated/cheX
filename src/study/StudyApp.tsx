import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnalyticsEvent, track } from '../analytics';
import { GameCanvas } from '../components/GameCanvas';
import { parseSquare } from '../engine';
import { usePreferences } from '../prefs/preferences';
import { THEMES } from '../render/theme';
import type { GameState } from '../types/game';
import { linePositions } from './positions';
import { STUDY_FILES, type StudyCategory, type StudyCollection, type StudyLine, type StudyMove } from './schema';
import { TABLEBASE_MAX_PIECES, describeTablebase, mateIn, pieceCount, probeTablebase, tablebaseLine, type TablebaseResult } from './tablebase';

const TABS: { id: StudyCategory; label: string }[] = [
  { id: 'opening', label: 'Openings' },
  { id: 'middlegame', label: 'Middlegames' },
  { id: 'endgame', label: 'Endgames' },
];

const PAGE = 120;

const ROLE_NOTE: Record<StudyMove['role'], string> = {
  theory: 'Book move',
  setup: 'Opponent’s move: sets up the position',
  solution: 'Best move: the one to find',
  reply: 'Opponent’s reply',
  tablebase: 'Perfect play (tablebase)',
};

type Loaded = Partial<Record<StudyCategory, StudyCollection | 'error'>>;

function useCollections(): [Loaded, (c: StudyCategory) => void] {
  const [data, setData] = useState<Loaded>({});
  const asked = useRef(new Set<StudyCategory>());
  const load = useCallback((c: StudyCategory) => {
    if (asked.current.has(c)) return;
    asked.current.add(c);
    fetch(STUDY_FILES[c])
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((j: StudyCollection) => setData((d) => ({ ...d, [c]: j })))
      .catch(() => setData((d) => ({ ...d, [c]: 'error' })));
  }, []);
  return [data, load];
}

function readUrl(): { cat: StudyCategory; line: string | null } {
  const q = new URLSearchParams(location.search);
  const line = q.get('line');
  const cat = (q.get('c') as StudyCategory) ?? (line?.startsWith('puzzle:') ? 'middlegame' : 'opening');
  return { cat: TABS.some((t) => t.id === cat) ? cat : 'opening', line };
}

function writeUrl(cat: StudyCategory, line: string | null) {
  const q = new URLSearchParams();
  q.set('c', cat);
  if (line) q.set('line', line);
  history.replaceState(null, '', `${location.pathname}?${q}`);
}

export function StudyApp() {
  const start = useMemo(readUrl, []);
  const [cat, setCat] = useState<StudyCategory>(start.cat);
  const [data, load] = useCollections();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<string>('');
  const [shown, setShown] = useState(PAGE);
  const [lineId, setLineId] = useState<string | null>(start.line);

  useEffect(() => load(cat), [cat, load]);
  useEffect(() => track(AnalyticsEvent.StudyCategoryViewed, { category: cat }), [cat]);
  useEffect(() => {
    if (lineId) track(AnalyticsEvent.StudyLineOpened, { category: cat, line: lineId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineId]);
  // A shared link to a puzzle may point at either puzzle file: load both.
  useEffect(() => {
    if (start.line?.startsWith('puzzle:')) (['middlegame', 'endgame'] as const).forEach(load);
  }, [start.line, load]);

  const col = data[cat];
  const lines = col && col !== 'error' ? col.lines : [];

  const filters = useMemo(() => {
    if (cat === 'opening') return ['A', 'B', 'C', 'D', 'E'].map((l) => ({ id: l, label: `ECO ${l}` }));
    const counts = new Map<string, number>();
    for (const l of lines) for (const t of l.themes) counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts]
      .filter(([, n]) => n >= 10)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([t]) => ({ id: t, label: t.replace(/([A-Z])/g, ' $1').toLowerCase() }));
  }, [cat, lines]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lines.filter((l) => {
      if (filter && (cat === 'opening' ? !l.eco?.startsWith(filter) : !l.themes.includes(filter))) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.eco?.toLowerCase() === q ||
        l.themes.some((t) => t.toLowerCase().includes(q)) ||
        l.moves.some((m) => m.san.toLowerCase() === q)
      );
    });
  }, [lines, query, filter, cat]);

  const line = useMemo(() => {
    if (!lineId) return null;
    for (const c of Object.values(data)) if (c && c !== 'error') for (const l of c.lines) if (l.id === lineId) return l;
    return null;
  }, [data, lineId]);

  const pick = (l: StudyLine) => {
    setLineId(l.id);
    writeUrl(cat, l.id);
    document.querySelector('.study-board-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const switchTab = (c: StudyCategory) => {
    setCat(c);
    setFilter('');
    setQuery('');
    setShown(PAGE);
    writeUrl(c, lineId);
  };

  return (
    <div className="study">
      <header className="top">
        <a className="brand" href="/">
          <img src="/icon.svg" alt="" width="30" height="30" />
          VoltChess
        </a>
        <nav aria-label="Site">
          <a href="/chess-variants/" className="hide-sm">Chess variants</a>
          <a href="/rules/" className="hide-sm">Rules</a>
          <a href="/blog/" className="hide-sm">Blog</a>
          <a href="/study/" aria-current="page">Study</a>
          <a className="btn" href="/">Play</a>
        </nav>
      </header>

      <div className="study-grid">
        <section className="study-list" aria-label="Lines">
          <h1>Study chess lines</h1>
          <p className="study-intro">Step through openings, middlegame and endgame positions one move at a time with the arrow keys.</p>
          <div className="study-tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={cat === t.id} className={cat === t.id ? 'is-on' : ''} onClick={() => switchTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          <input
            className="study-search"
            type="search"
            placeholder={cat === 'opening' ? 'Search: Sicilian, B90, Nf3…' : 'Search: fork, rook, mate…'}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            aria-label="Search lines"
          />
          {filters.length > 0 && (
            <div className="study-filters">
              {filters.map((f) => (
                <button key={f.id} className={filter === f.id ? 'is-on' : ''} onClick={() => setFilter(filter === f.id ? '' : f.id)} aria-pressed={filter === f.id}>
                  {f.label}
                </button>
              ))}
            </div>
          )}
          {!col && <p className="study-empty">Loading…</p>}
          {col === 'error' && <p className="study-empty">Couldn’t load this collection.</p>}
          {col && col !== 'error' && col.count === 0 && (
            <p className="study-empty">No {TABS.find((t) => t.id === cat)?.label.toLowerCase()} imported yet.</p>
          )}
          {col && col !== 'error' && col.count > 0 && (
            <>
              <p className="study-count">
                {matches.length.toLocaleString()} of {col.count.toLocaleString()}
              </p>
              <ul className="study-items">
                {matches.slice(0, shown).map((l) => (
                  <li key={l.id}>
                    <button className={l.id === lineId ? 'is-on' : ''} onClick={() => pick(l)}>
                      <span className="si-name">{l.name}</span>
                      <span className="si-meta">
                        {l.eco && <b>{l.eco}</b>}
                        {l.rating && <b>{l.rating}</b>}
                        {l.category === 'opening'
                          ? l.moves.slice(0, 6).map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}.${m.san}` : m.san)).join(' ') + (l.moves.length > 6 ? ' …' : '')
                          : `${Math.ceil((l.moves.length - 1) / 2)}-move puzzle`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {matches.length > shown && (
                <button className="ghost study-more" onClick={() => setShown(shown + PAGE)}>
                  Show more
                </button>
              )}
            </>
          )}
        </section>

        <section className="study-board-panel" aria-label="Walkthrough">
          {line ? <Walkthrough key={line.id} line={line} /> : <Placeholder />}
        </section>
      </div>
    </div>
  );
}

function Placeholder() {
  return (
    <div className="study-placeholder">
      <p>Pick a line from the list to step through it.</p>
      <p className="study-keys">
        <kbd>←</kbd> <kbd>→</kbd> step · <kbd>Home</kbd> <kbd>End</kbd> jump · <kbd>F</kbd> flip
      </p>
    </div>
  );
}

/**
 * Board size: as wide as the panel allows (at most `max`), and short enough that the whole
 * walkthrough (title, board, controls, moves, tablebase, source) fits the panel's height.
 * Everything around the board has a fixed height, so it's measured once per layout as
 * walkthrough height minus board height. On desktop the panel is exactly the space under the
 * header; when stacked on a phone, the window height is the limit.
 */
function useBoardFit(max = 440) {
  const boardRef = useRef<HTMLDivElement>(null);
  const walkRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(0);
  useLayoutEffect(() => {
    const board = boardRef.current;
    const walk = walkRef.current;
    const panel = walk?.parentElement;
    if (!board || !walk || !panel) return;
    const fit = () => {
      const chrome = walk.offsetHeight - board.offsetHeight;
      const stacked = innerWidth <= 860; // same breakpoint as study.css
      const room = (stacked ? innerHeight : panel.clientHeight) - chrome;
      const s = Math.floor(Math.max(160, Math.min(board.clientWidth, max, room)) / 8) * 8;
      setSize((prev) => (prev === s ? prev : s));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(panel);
    ro.observe(board);
    addEventListener('resize', fit);
    return () => (ro.disconnect(), removeEventListener('resize', fit));
  }, [max]);
  return { boardRef, walkRef, size };
}

function Walkthrough({ line: base }: { line: StudyLine }) {
  const prefs = usePreferences();
  const [extra, setExtra] = useState<StudyMove[]>([]);
  const line = useMemo(() => (extra.length ? { ...base, moves: [...base.moves, ...extra] } : base), [base, extra]);
  const positions = useMemo(() => linePositions(line), [line]);
  const [ply, setPly] = useState(0);
  const [flipped, setFlipped] = useState(base.orientation === 'black');
  const { boardRef, walkRef, size } = useBoardFit();
  const last = line.moves.length;

  const go = useCallback((p: number) => setPly(Math.max(0, Math.min(last, p))), [last]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') go(ply + 1);
      else if (e.key === 'ArrowLeft') go(ply - 1);
      else if (e.key === 'Home' || e.key === 'ArrowUp') go(0);
      else if (e.key === 'End' || e.key === 'ArrowDown') go(last);
      else if (e.key === 'f' || e.key === 'F') setFlipped((f) => !f);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, ply, last]);

  // Keep the current move visible in the move list.
  useEffect(() => {
    document.querySelector('.study-moves .is-current')?.scrollIntoView({ block: 'nearest' });
  }, [ply]);

  const state: GameState = positions[ply];
  const move = ply > 0 ? line.moves[ply - 1] : null;
  const fen = move?.fen ?? line.startFen;
  const highlights = useMemo(() => {
    const kingSq = (() => {
      if (!move || !/[+#]$/.test(move.san)) return null;
      const b = state.board;
      const idx = b.squares.findIndex((id) => id && b.pieces[id].kind === 'king' && b.pieces[id].color === state.turn);
      return idx < 0 ? null : { file: idx % b.width, rank: Math.floor(idx / b.width) };
    })();
    return {
      lastMove: move ? { from: parseSquare(move.uci.slice(0, 2)), to: parseSquare(move.uci.slice(2, 4)) } : null,
      selected: null,
      quietTargets: [],
      captureTargets: [],
      checkSquare: kingSq,
    };
  }, [move, state]);

  const pairs = useMemo(() => {
    // Move list rows: number + white + black, starting from whoever moves first.
    const firstBlack = line.startFen.split(' ')[1] === 'b';
    const startNo = Number(line.startFen.split(' ')[5] ?? 1);
    const rows: { no: number; w?: number; b?: number }[] = [];
    line.moves.forEach((_, i) => {
      const black = (i + (firstBlack ? 1 : 0)) % 2 === 1;
      const no = startNo + Math.floor((i + (firstBlack ? 1 : 0)) / 2);
      if (!black || !rows.length || rows.at(-1)!.no !== no) rows.push({ no });
      rows.at(-1)![black ? 'b' : 'w'] = i + 1;
    });
    return rows;
  }, [line]);

  return (
    <div className="walk" ref={walkRef}>
      <header className="walk-head">
        <span className="kicker">{line.category === 'opening' ? `Opening · ${line.eco}` : `${line.category === 'endgame' ? 'Endgame' : 'Middlegame'} puzzle · rated ${line.rating}`}</span>
        <h2>{line.name}</h2>
        {line.category !== 'opening' && line.themes.length > 0 && (
          <p className="walk-themes">{line.themes.map((t) => t.replace(/([A-Z])/g, ' $1').toLowerCase()).join(' · ')}</p>
        )}
      </header>

      <div className="walk-board" ref={boardRef} style={size ? { height: size } : undefined}>
        {size > 0 && (
          <div style={{ width: size, height: size }}>
            <GameCanvas
              board={state.board}
              size={size}
              highlights={highlights}
              onSquare={() => {}}
              flipped={flipped}
              theme={THEMES[prefs.theme]}
              pieceStyle={prefs.pieceStyle}
            />
          </div>
        )}
      </div>

      <div className="walk-nav" role="group" aria-label="Step through moves">
        <button onClick={() => go(0)} disabled={ply === 0} aria-label="Start">⏮</button>
        <button onClick={() => go(ply - 1)} disabled={ply === 0} aria-label="Previous move">◀</button>
        <span className="walk-pos" aria-live="polite">
          {move ? `${move.san}` : 'Start'} <small>{ply}/{last}</small>
        </span>
        <button onClick={() => go(ply + 1)} disabled={ply === last} aria-label="Next move">▶</button>
        <button onClick={() => go(last)} disabled={ply === last} aria-label="End">⏭</button>
        <button onClick={() => setFlipped((f) => !f)} aria-label="Flip board" title="Flip board (F)">⇅</button>
      </div>

      <p className={`walk-note role-${move?.role ?? 'start'}`}>
        {move
          ? ROLE_NOTE[move.role]
          : line.category === 'opening'
            ? 'Start position. Press → to play the first move.'
            : `${line.startFen.split(' ')[1] === 'w' ? 'White' : 'Black'} to move. Press → to see the move that sets up the puzzle.`}
      </p>

      <ol className="study-moves" aria-label="Moves">
        {pairs.map((r) => (
          <li key={r.no}>
            <span className="mv-no">{r.no}.</span>
            {r.w ? <MoveCell i={r.w} m={line.moves[r.w - 1]} current={ply === r.w} onClick={go} /> : <span className="mv">…</span>}
            {r.b ? <MoveCell i={r.b} m={line.moves[r.b - 1]} current={ply === r.b} onClick={go} /> : <span />}
          </li>
        ))}
      </ol>

      <TablebasePanel fen={fen} atEnd={ply === last} lastPly={last} onExtend={(moves) => setExtra((e) => [...e, ...moves])} />

      <p className="walk-source">
        Source:{' '}
        <a href={line.source.url} target="_blank" rel="noopener">
          {line.source.id === 'lichess-openings' ? 'lichess-org/chess-openings' : `Lichess puzzle ${line.source.ref}`}
        </a>{' '}
        ({line.source.license})
      </p>
    </div>
  );
}

function MoveCell({ i, m, current, onClick }: { i: number; m: StudyMove; current: boolean; onClick: (p: number) => void }) {
  return (
    <button className={`mv role-${m.role}${current ? ' is-current' : ''}`} onClick={() => onClick(i)} aria-current={current || undefined}>
      {m.san}
    </button>
  );
}

function TablebasePanel({ fen, atEnd, lastPly, onExtend }: { fen: string; atEnd: boolean; lastPly: number; onExtend: (m: StudyMove[]) => void }) {
  const pieces = pieceCount(fen);
  const [res, setRes] = useState<TablebaseResult | null | 'error'>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (pieces > TABLEBASE_MAX_PIECES) return;
    const ac = new AbortController();
    setRes(null);
    const t = setTimeout(() => {
      probeTablebase(fen, ac.signal).then(
        (r) => setRes(r),
        (e) => !ac.signal.aborted && (console.warn(e), setRes('error')),
      );
    }, 250); // don't probe every position while someone holds an arrow key
    return () => (clearTimeout(t), ac.abort());
  }, [fen, pieces]);

  if (pieces > TABLEBASE_MAX_PIECES)
    return (
      <div className="walk-tb is-idle">
        <strong>Endgame tablebase</strong>
        <span>Answers positions with {TABLEBASE_MAX_PIECES} pieces or fewer ({pieces} now).</span>
      </div>
    );
  return (
    <div className="walk-tb">
      <strong>Endgame tablebase</strong>
      {res === null && <span>Checking…</span>}
      {res === 'error' && <span>Couldn’t reach the tablebase.</span>}
      {res && res !== 'error' && (
        <>
          <span>{describeTablebase(res)}</span>
          {res.moves[0] && !res.checkmate && !res.stalemate && (
            <span>
              Best move: <b>{res.moves[0].san}</b>
              {mateIn(res) != null && <> · mate in {mateIn(res)}</>}
            </span>
          )}
          {atEnd && res.moves[0] && !res.checkmate && !res.stalemate && (
            <button
              className="ghost"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  onExtend(await tablebaseLine(fen, 20, lastPly + 1));
                } catch {
                  setRes('error');
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? 'Working…' : 'Continue with perfect play'}
            </button>
          )}
        </>
      )}
    </div>
  );
}
