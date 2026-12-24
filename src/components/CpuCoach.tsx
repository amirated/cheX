import { useEffect, useRef, type ReactNode } from 'react';
import { isGameOver, legalMoves } from '../engine';
import { modOfMove } from '../engine/rules/charges';
import { CPU_COLOR, PLAYER_COLOR } from '../cpu/mode';
import type { GameState, Move } from '../types/game';
import { modInfo } from '../variants/catalog';

/** The coach stops after this many plies: by then the player has seen what it shows. */
export const COACH_PLIES = 20;

export interface Lesson {
  /** Which lesson this is: the chat shows each one once, in the order they came up. */
  id: string;
  text: ReactNode;
  /** A cartridge whose moves to draw on the board (the player's own, ready to try). */
  modId?: string | null;
}

/** Who played history[i]: White moves first, so even plies are White's. */
const byWhite = (i: number) => i % 2 === 0;

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * The first game against the computer, explained as it happens, one line at a time: who the
 * opponent is, what the CPU's power-up moves were, that each piece gets its power-up once per
 * game (the diamond on it goes hollow), and an invitation to try one. The line sits beside the
 * board, under the CPU's bar; only the leaps are drawn on the board. Nothing waits on the coach.
 */
export function coachLesson(state: GameState): Lesson | null {
  if (isGameOver(state) || state.ply > COACH_PLIES) return null;
  const history = state.history;
  const cpuMods = history.filter((m, i) => byWhite(i) === (CPU_COLOR === 'white') && modOfMove(m));
  const myMods = history.filter((m, i) => byWhite(i) === (PLAYER_COLOR === 'white') && modOfMove(m));
  const last: Move | undefined = history.at(-1);
  const lastMod = last ? modOfMove(last) : null;
  const myTurn = state.turn === PLAYER_COLOR;
  // My own power-up moves available right now, preferring the cartridge the CPU just showed.
  const mine = myTurn ? legalMoves(state).filter((m) => modOfMove(m)) : [];
  const offerMod = mine.some((m) => modOfMove(m) === lastMod) ? lastMod : mine.length ? modOfMove(mine[0]) : null;
  const canTry = myMods.length === 0 && !!offerMod;
  const piece = (id: string | null) => (id ? (modInfo(id)?.piece ?? 'piece') : 'piece');

  if (state.ply === 0) {
    return {
      id: 'intro',
      text: (
        <>
          <strong>You’re Black, playing the computer (CPU).</strong> It plays White and moves first.
        </>
      ),
    };
  }
  if (!myTurn && lastMod && myMods.length === 1) {
    return {
      id: 'used',
      text: (
        <>
          <strong>Power-up used!</strong> The diamond on that {piece(lastMod)} is hollow now: each piece gets its power-up once
          per game.
        </>
      ),
    };
  }
  if (myTurn && lastMod && cpuMods.length <= 2) {
    const info = modInfo(lastMod);
    const name = info ? lower(info.ability) : 'power-up move';
    const text =
      cpuMods.length === 1 ? (
        <>
          <strong>That was a {name}</strong>, a power-up move a normal {piece(lastMod)} can’t make. It’s single-use: the CPU’s{' '}
          {piece(lastMod)} has spent it (its diamond went hollow).
          {canTry && <> Your {piece(offerMod)}s have one each: tap a glowing one.</>}
        </>
      ) : (
        <>
          <strong>Another {name}.</strong> That {piece(lastMod)}’s power-up is spent too.
          {canTry && <> Yours are still ready: tap a glowing {piece(offerMod)}.</>}
        </>
      );
    return { id: `cpu-mod-${cpuMods.length}`, text, modId: canTry ? offerMod : null };
  }
  if (myTurn && state.ply === 1) {
    return {
      id: 'your-move',
      text: (
        <>
          <strong>Your move.</strong> Tap one of your pieces to see where it can go.
        </>
      ),
    };
  }
  if (myTurn && canTry && cpuMods.length > 0) {
    return {
      id: 'try',
      text: (
        <>
          <strong>Your {piece(offerMod)}s have the same power-up,</strong> once each. Tap a glowing {piece(offerMod)} to try it.
        </>
      ),
      modId: offerMod,
    };
  }
  // Nothing new to point out: a reminder of what the diamonds mean, so the line is never stale.
  return {
    id: 'reminder',
    text: (
      <>
        <strong>Diamonds are power-ups.</strong> A filled diamond on a piece means its one-time power-up is still ready; it
        goes hollow once used.
      </>
    ),
  };
}

export interface CoachMessage {
  id: string;
  text: ReactNode;
  /** The move it came up on (shown like a chat timestamp). */
  move: number;
}

/**
 * The coach as a one-way chat beside the board: each new lesson arrives as a message at the
 * bottom, with a short glow to draw the eye, and earlier ones stay a scroll away for anyone who
 * missed them. It has a fixed height, so the board never changes size as messages arrive.
 */
export function CoachFeed({ messages, onClose }: { messages: CoachMessage[]; onClose: () => void }) {
  const list = useRef<HTMLOListElement>(null);
  const newest = messages.at(-1)?.id;
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reduced ? 'auto' : 'smooth' });
  }, [newest]);

  return (
    <section className="coach-feed" aria-label="Coach">
      <header>
        <span className="coach-dot" aria-hidden />
        <span>Coach</span>
        <button type="button" aria-label="Close coach" title="Close coach" onClick={onClose}>
          ×
        </button>
      </header>
      <ol ref={list} aria-live="polite">
        {messages.map((m) => (
          <li key={m.id} className={m.id === newest ? 'is-new' : undefined}>
            <span className="coach-move">{m.move === 0 ? 'Start' : `Move ${m.move}`}</span>
            <p>{m.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
