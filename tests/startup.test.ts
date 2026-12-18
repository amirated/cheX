import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHESS_FACTS } from '../src/content/chessFacts';
import { BOARD_DENSITY, startDensity, upgradeDensity } from '../src/render/density';

/** A browser-like window and navigator for the density rules. */
function device({ dpr, cores, memory, saveData }: { dpr: number; cores?: number; memory?: number; saveData?: boolean }) {
  vi.stubGlobal('window', { devicePixelRatio: dpr });
  vi.stubGlobal('navigator', { hardwareConcurrency: cores, deviceMemory: memory, connection: saveData === undefined ? undefined : { saveData } });
}

afterEach(() => vi.unstubAllGlobals());

describe('board density', () => {
  it('starts at 2× on a 3× phone, and at the screen density below that', () => {
    device({ dpr: 3 });
    expect(startDensity()).toBe(BOARD_DENSITY.START);
    device({ dpr: 1.5 });
    expect(startDensity()).toBe(1.5);
  });

  it('moves up to the screen density on a capable phone', () => {
    device({ dpr: 3, cores: 8, memory: 8 });
    expect(upgradeDensity()).toBe(3);
    device({ dpr: 3.5, cores: 8 }); // no memory figure (Safari, Firefox): cores decide; MAX caps it
    expect(upgradeDensity()).toBe(BOARD_DENSITY.MAX);
  });

  it('stays at the start density on a modest phone, with data saving on, or on a 2× screen', () => {
    device({ dpr: 3, cores: 8, memory: 2 });
    expect(upgradeDensity()).toBeNull();
    device({ dpr: 3, cores: 2 });
    expect(upgradeDensity()).toBeNull();
    device({ dpr: 3, cores: 8, memory: 8, saveData: true });
    expect(upgradeDensity()).toBeNull();
    device({ dpr: 2, cores: 8, memory: 8 });
    expect(upgradeDensity()).toBeNull();
  });
});

describe('chess facts', () => {
  it('has plenty of short, distinct facts', () => {
    expect(CHESS_FACTS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(CHESS_FACTS).size).toBe(CHESS_FACTS.length);
    for (const f of CHESS_FACTS) expect(f.length).toBeLessThanOrEqual(150);
  });
});
