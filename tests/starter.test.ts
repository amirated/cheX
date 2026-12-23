import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** The bay is read when the module loads, so each case starts from a fresh copy. */
async function visit(saved: Record<string, string>) {
  const store = new Map(Object.entries(saved));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
  vi.resetModules();
  return { store, loadout: await import('../src/variants/loadout'), starter: await import('../src/variants/starter') };
}

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe('starter cartridge', () => {
  it('is plugged in for a first-time player', async () => {
    const { loadout, starter } = await visit({});
    expect(loadout.getLoadout()).toEqual(['knightCamel']);
    expect(starter.hintDone()).toBe(false);
  });

  it('stays for the next visit once the hint is finished', async () => {
    const first = await visit({});
    first.starter.rememberHint();
    first.loadout.setLoadout(first.loadout.getLoadout());
    const next = await visit(Object.fromEntries(first.store));
    expect(next.loadout.getLoadout()).toEqual(['knightCamel']);
    expect(next.starter.hintDone()).toBe(true);
  });

  it('leaves earlier players’ bays alone, empty ones included', async () => {
    expect((await visit({ 'voltchess:tour': 'done' })).loadout.getLoadout()).toEqual([]);
    expect((await visit({ 'chex:loadout': '[]' })).loadout.getLoadout()).toEqual([]);
    expect((await visit({ 'chex:loadout': '["pawnRam"]' })).loadout.getLoadout()).toEqual(['pawnRam']);
  });
});

describe('second cartridge offer', () => {
  it('is made once, to a player with exactly one cartridge', async () => {
    const { starter } = await visit({});
    expect(starter.secondModFor(['knightCamel'])).toBe('rookSlip');
    expect(starter.secondModFor(['rookSlip'])).toBe('knightCamel');
    expect(starter.secondModFor([])).toBeNull();
    expect(starter.secondModFor(['knightCamel', 'pawnRam'])).toBeNull();
    starter.rememberOffer();
    expect(starter.secondModFor(['knightCamel'])).toBeNull();
  });
});
