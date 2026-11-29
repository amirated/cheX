import { describe, expect, it } from 'vitest';
import { replayMatch } from '../src/account/replayMatch';
import { rulesetFor } from '../src/variants/catalog';

const c = (file: number, rank: number) => ({ file, rank });

describe('replayMatch (profile review of the latest game)', () => {
  it("rebuilds a finished game from the server's compact moves", () => {
    // Scholar's mate, as the server stores it: { from, to } only.
    const moves = [
      [c(4, 1), c(4, 3)], [c(4, 6), c(4, 4)], [c(5, 0), c(2, 3)], [c(1, 7), c(2, 5)],
      [c(3, 0), c(7, 4)], [c(6, 7), c(5, 5)], [c(7, 4), c(5, 6)],
    ].map(([from, to]) => ({ from, to }));
    const { state, complete } = replayMatch({ name: 'standard', modifiers: [] }, moves);
    expect(complete).toBe(true);
    expect(state.status).toBe('checkmate');
    expect(state.winner).toBe('white');
    expect(state.history).toHaveLength(7);
  });

  it('replays mod moves with the ruleset the game started with', () => {
    // Camel knight: b1 → c4 is a (1,3) leap, only legal with the mod plugged in.
    const camel = [{ from: c(1, 0), to: c(2, 3) }];
    expect(replayMatch(rulesetFor(['knightCamel'], () => 1), camel).complete).toBe(true);
    expect(replayMatch({ name: 'standard', modifiers: [] }, camel).complete).toBe(false);
  });

  it('stops at a move that does not apply instead of showing a wrong position', () => {
    const { state, complete } = replayMatch({ name: 'standard', modifiers: [] }, [
      { from: c(4, 1), to: c(4, 3) },
      { from: c(4, 1), to: c(4, 2) }, // nothing on e2 any more
    ]);
    expect(complete).toBe(false);
    expect(state.ply).toBe(1);
  });
});
