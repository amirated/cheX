import { afterEach, describe, expect, it, vi } from 'vitest';
import '../src/engine';
import { createGameState, fromFEN, gameReducer, isGameOver, legalMoves, sameCoord, standardBoard } from '../src/engine';
import { modOfMove } from '../src/engine/rules/charges';
import { chooseCpuMove, evaluate } from '../src/cpu/opponent';
import { rulesetFor } from '../src/variants/catalog';
import type { GameState, Move } from '../src/types/game';

/** A seeded random source, so games are repeatable. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const play = (state: GameState, m: Move) => gameReducer(state, { type: 'move', from: m.from, to: m.to, promotion: m.promotion ?? undefined });
const isLegal = (state: GameState, m: Move) => legalMoves(state).some((l) => sameCoord(l.from, m.from) && sameCoord(l.to, m.to));
const uci = (m: Move) => `${'abcdefgh'[m.from.file]}${m.from.rank + 1}${'abcdefgh'[m.to.file]}${m.to.rank + 1}`;

describe('computer opponent', () => {
  it('opens with a normal first move', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const start = createGameState(standardBoard(), rulesetFor(['knightCamel']));
      const m = chooseCpuMove(start, { random: seeded(seed) })!;
      expect(['e2e4', 'd2d4', 'g1f3', 'c2c4']).toContain(uci(m));
      expect(modOfMove(m)).toBeNull();
    }
  });

  it('shows its power-ups within its first few moves', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const random = seeded(seed);
      let state = createGameState(standardBoard(), rulesetFor(['knightCamel']));
      let leaps = 0;
      for (let ply = 0; ply < 10 && !isGameOver(state); ply++) {
        // White is the CPU; Black answers with a plain random legal move.
        const moves = legalMoves(state);
        const m = state.turn === 'white' ? chooseCpuMove(state, { random })! : moves.filter((x) => !modOfMove(x))[Math.floor(random() * moves.length) % moves.filter((x) => !modOfMove(x)).length];
        if (state.turn === 'white' && modOfMove(m)) leaps++;
        state = play(state, m);
      }
      expect(leaps).toBeGreaterThanOrEqual(1);
    }
  });

  it('always plays a legal move, through a whole game against itself', () => {
    const random = seeded(7);
    let state = createGameState(standardBoard(), rulesetFor(['knightCamel', 'rookSlip']));
    for (let ply = 0; ply < 80 && !isGameOver(state); ply++) {
      const m = chooseCpuMove(state, { random })!;
      expect(isLegal(state, m)).toBe(true);
      state = play(state, m);
    }
  });

  it('takes a mate in one', () => {
    // White: Qh5 and Bc4 against the uncastled king; Qxf7 is mate (Scholar's mate).
    const state = fromFEN('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4');
    const m = chooseCpuMove(state, { random: seeded(3) })!;
    expect(uci(m)).toBe('h5f7');
  });

  it("doesn't leave its queen to be taken", () => {
    // Black's pawn on e5... White's queen on d4 is attacked by the c5 pawn: it must move away.
    const state = fromFEN('rnbqkbnr/pp1p1ppp/8/2p1p3/3Q4/8/PPP1PPPP/RNB1KBNR w KQkq - 0 3');
    for (let seed = 1; seed <= 10; seed++) {
      const m = chooseCpuMove(state, { random: seeded(seed) })!;
      const after = play(state, m);
      const queenSafe = !legalMoves(after).some((r) => r.flags.includes('capture') && after.board.pieces[after.board.squares[r.to.rank * 8 + r.to.file]!]?.kind === 'queen');
      expect(queenSafe).toBe(true);
    }
  });

  it('counts material from its own side', () => {
    const board = fromFEN('4k3/8/8/8/8/8/8/3QK3 w - - 0 1').board;
    expect(evaluate(board, 'white')).toBeGreaterThan(8);
    expect(evaluate(board, 'black')).toBeLessThan(-8);
  });
});

describe('who you play on this device', () => {
  async function visit(saved: Record<string, string>) {
    const store = new Map(Object.entries(saved));
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    vi.resetModules();
    return { store, mode: await import('../src/cpu/mode') };
  }
  afterEach(() => vi.unstubAllGlobals());

  it('is the computer for a new player', async () => {
    const { mode } = await visit({});
    expect(mode.getLocalOpponent()).toBe('cpu');
  });

  it('is the computer for a returning player too', async () => {
    const { mode } = await visit({ 'voltchess:tour': 'done', 'voltchess:opponent': 'human' });
    expect(mode.getLocalOpponent()).toBe('cpu');
  });

  it('switches to two players for this visit only', async () => {
    const first = await visit({});
    first.mode.setLocalOpponent('human');
    expect(first.mode.getLocalOpponent()).toBe('human');
    const next = await visit(Object.fromEntries(first.store));
    expect(next.mode.getLocalOpponent()).toBe('cpu');
  });
});
