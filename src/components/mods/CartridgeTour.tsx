import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AnalyticsEvent, track } from '../../analytics';
import { modInfo } from '../../variants/catalog';
import { MoveDiagram } from './MoveDiagram';

/**
 * First-run walkthrough of the mod bay. A new player starts with an empty bay (classic chess);
 * the tour points at the bay, has them plug in the Camel Knight themselves, then explains what
 * it changes. Each step spotlights one element on the page; the rest of the page is dimmed and
 * blocked so a stray tap can't derail it. Shown once per device (`voltchess:tour`).
 */

const KEY = 'voltchess:tour';
const DEMO = 'knightCamel';

export function tourDone(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return true; // no storage: don't nag on every visit
  }
}

function finish() {
  try {
    localStorage.setItem(KEY, 'done');
  } catch {
    /* session only */
  }
}

interface Props {
  loadout: string[];
  libraryOpen: boolean;
  onCloseLibrary: () => void;
  onDone: () => void;
}

interface Step {
  /** CSS selector of the element to spotlight. */
  target: string;
  kicker: string;
  title: string;
  body: ReactNode;
  /** The player acts on the spotlit element instead of pressing Next. */
  action?: string;
  next?: string;
}

const PAD = 8;

export function CartridgeTour({ loadout, libraryOpen, onCloseLibrary, onDone }: Props) {
  const [i, setI] = useState(0);
  const demo = modInfo(DEMO);
  const plugged = loadout.includes(DEMO);

  const steps: Step[] = [
    {
      target: '.mod-bay',
      kicker: 'Mods · 1 of 5',
      title: 'This is the mod bay',
      body: (
        <>
          <p>It has four slots, one for each kind of piece: knight, rook, bishop and pawn.</p>
          <p>Right now every slot is empty, so this is classic chess. Plug a cartridge into a slot and that piece learns a new move.</p>
        </>
      ),
      next: 'Next',
    },
    {
      target: '[data-tour="slot-knight"]',
      kicker: 'Mods · 2 of 5',
      title: 'Open the knight slot',
      body: <p>Tap the knight slot to open the mod library, where every cartridge is listed with what it does.</p>,
      action: 'Tap the knight slot',
    },
    {
      target: `[data-tour="plug-${DEMO}"]`,
      kicker: 'Mods · 3 of 5',
      title: `Plug in ${demo?.name ?? 'a cartridge'}`,
      body: <p>Each card shows the move it adds. Tap the button to plug {demo?.name ?? 'it'} into the knight slot.</p>,
      action: 'Tap the button',
    },
    {
      target: `[data-tour="slot-knight"]`,
      kicker: 'Mods · 4 of 5',
      title: 'Your knights just changed',
      body: (
        <>
          {demo && (
            <div className="tour-diagram" style={{ ['--shell' as string]: demo.shell }}>
              <MoveDiagram mod={demo} />
              <span>
                <i className="md-key md-key-base" /> usual move
                <br />
                <i className="md-key md-key-added" /> added by the cartridge
              </span>
            </div>
          )}
          <p>
            Knights keep their L-shaped jump and gain a long leap: three squares straight, then one to the side. Each knight can use
            it <strong>once per game</strong>; the chips on the piece show what's left. Its ordinary moves are always free.
          </p>
        </>
      ),
      next: 'Next',
    },
    {
      target: '.mod-bay',
      kicker: 'Mods · 5 of 5',
      title: 'Same rules on both sides',
      body: (
        <>
          <p>Your opponent's knights get the same cartridge, so the game stays fair. Quick match pairs you with players using the same cartridges.</p>
          <p>Fill the other slots the same way, or tap a cartridge in the bay to eject it and go back to classic chess.</p>
        </>
      ),
      next: 'Start playing',
    },
  ];

  // Steps the player completes by doing the thing, not by pressing Next.
  useEffect(() => {
    if (i === 1 && libraryOpen) setI(2);
    if (i === 1 && plugged) setI(3); // plugged in some other way: skip ahead
    if (i === 2 && plugged) {
      onCloseLibrary();
      setI(3);
    }
    if (i === 2 && !libraryOpen && !plugged) setI(1); // closed the library without plugging in
  }, [i, libraryOpen, plugged, onCloseLibrary]);

  const step = steps[i];
  const rect = useTargetRect(step.target);
  useEffect(() => track(AnalyticsEvent.TourStepViewed, { step: i + 1, of: steps.length }), [i, steps.length]);

  const close = () => {
    if (i === steps.length - 1) track(AnalyticsEvent.TourCompleted);
    else track(AnalyticsEvent.TourSkipped, { at_step: i + 1 });
    finish();
    onDone();
  };

  const hole = rect && { left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 };
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      {hole ? (
        <>
          {/* Four blockers around the spotlight; the spotlight itself stays tappable only on action steps. */}
          <div className="tour-block" style={{ left: 0, top: 0, right: 0, height: Math.max(0, hole.top) }} />
          <div className="tour-block" style={{ left: 0, top: hole.top + hole.height, right: 0, bottom: 0 }} />
          <div className="tour-block" style={{ left: 0, top: hole.top, width: Math.max(0, hole.left), height: hole.height }} />
          <div className="tour-block" style={{ left: hole.left + hole.width, top: hole.top, right: 0, height: hole.height }} />
          <div className={`tour-hole${step.action ? ' is-action' : ''}`} style={hole} />
        </>
      ) : (
        <div className="tour-block" style={{ inset: 0 }} />
      )}
      <TourCard hole={hole}>
        <span className="codex-kicker">{step.kicker}</span>
        <h2 id="tour-title">{step.title}</h2>
        {step.body}
        <div className="tour-actions">
          {step.next ? (
            <button type="button" className="reset" onClick={() => (i === steps.length - 1 ? close() : setI(i + 1))}>
              {step.next}
            </button>
          ) : (
            <span className="tour-hint">{step.action}</span>
          )}
          <button type="button" className="ghost" onClick={close}>
            Skip tour
          </button>
        </div>
      </TourCard>
    </div>
  );
}

/** Tracks the target's position every frame (layout shifts, the library sliding in, scrolling). */
function useTargetRect(selector: string): DOMRect | null {
  const [rect, setRect] = useState<DOMRect | null>(null);
  useEffect(() => {
    let raf = 0;
    let last = '';
    const tick = () => {
      const el = document.querySelector(selector);
      const r = el?.getBoundingClientRect() ?? null;
      const sig = r ? `${r.left|0},${r.top|0},${r.width|0},${r.height|0}` : '';
      if (sig !== last) {
        last = sig;
        setRect(r && r.width > 0 ? r : null);
        // Bring it into view once (the library card can start below the fold).
        if (el && r && (r.bottom > innerHeight || r.top < 0)) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [selector]);
  return rect;
}

/** The explanation card: below the spotlight if it fits, else above, else pinned to the bottom. */
function TourCard({ hole, children }: { hole: { left: number; top: number; width: number; height: number } | null; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const h = el.offsetHeight;
    const w = Math.min(380, innerWidth - 24);
    const gap = 14;
    if (!hole) {
      setStyle({ width: w, left: (innerWidth - w) / 2, top: Math.max(12, (innerHeight - h) / 2) });
      return;
    }
    const left = Math.min(Math.max(12, hole.left + hole.width / 2 - w / 2), innerWidth - w - 12);
    const below = hole.top + hole.height + gap;
    const above = hole.top - gap - h;
    const top = below + h <= innerHeight - 12 ? below : above >= 12 ? above : innerHeight - h - 12;
    setStyle({ width: w, left, top });
  }, [hole?.left, hole?.top, hole?.width, hole?.height, children]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="tour-card" ref={ref} style={style}>
      {children}
    </div>
  );
}
