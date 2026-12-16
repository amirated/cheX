import { describe, expect, it } from 'vitest';
import {
  countryFromTrace,
  detectRegion,
  regionForCountry,
  regionForTimeZone,
  regionOverride,
  STRICT_COUNTRIES,
} from '../src/analytics/region';

/** A Storage stand-in for the override's per-tab memory. */
function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

const trace = (loc: string) => `fl=987f52\nh=voltchess.com\nip=203.0.113.7\nloc=${loc}\ntls=TLSv1.3\n`;

describe('regionForCountry', () => {
  it('treats every EU, EEA, UK and Swiss country as strict', () => {
    for (const c of ['DE', 'FR', 'IE', 'PL', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH']) expect(regionForCountry(c)).toBe('strict');
    expect(STRICT_COUNTRIES.size).toBe(27 + 7 + 3 + 6);
  });

  it('treats other countries as standard, whatever the case', () => {
    for (const c of ['IN', 'US', 'BR', 'JP', 'in']) expect(regionForCountry(c)).toBe('standard');
  });

  it('treats an unknown country as strict', () => {
    for (const c of [null, undefined, '', 'XX', 'T1']) expect(regionForCountry(c)).toBe('strict');
  });
});

describe('regionForTimeZone', () => {
  it('places European and Atlantic-island zones in the strict region', () => {
    for (const z of ['Europe/Berlin', 'Europe/London', 'Europe/Zurich', 'Atlantic/Canary', 'Atlantic/Reykjavik']) {
      expect(regionForTimeZone(z)).toBe('strict');
    }
  });

  it('places other zones in the standard region, and a missing one in strict', () => {
    for (const z of ['Asia/Kolkata', 'America/New_York', 'Atlantic/Bermuda']) expect(regionForTimeZone(z)).toBe('standard');
    expect(regionForTimeZone(undefined)).toBe('strict');
  });
});

describe('countryFromTrace', () => {
  it("reads the loc line of Cloudflare's trace", () => {
    expect(countryFromTrace(trace('IN'))).toBe('IN');
    expect(countryFromTrace('h=voltchess.com\n')).toBeNull();
  });
});

describe('regionOverride', () => {
  it('reads ?privacy_region and keeps it for the tab until turned off', () => {
    const session = memoryStorage();
    expect(regionOverride('?privacy_region=eu', session)).toBe('strict');
    expect(regionOverride('', session)).toBe('strict');
    expect(regionOverride('?privacy_region=other', session)).toBe('standard');
    expect(regionOverride('?privacy_region=off', session)).toBeNull();
    expect(regionOverride('', session)).toBeNull();
  });

  it('ignores values it does not know', () => {
    expect(regionOverride('?privacy_region=mars', memoryStorage())).toBeNull();
  });
});

describe('detectRegion', () => {
  const base = { search: '', session: memoryStorage(), timeZone: () => 'Asia/Kolkata' };

  it('uses the country Cloudflare reports', async () => {
    expect(await detectRegion({ ...base, fetchTrace: async () => trace('DE') })).toBe('strict');
    expect(await detectRegion({ ...base, timeZone: () => 'Europe/Paris', fetchTrace: async () => trace('IN') })).toBe('standard');
  });

  it('falls back to the time zone when the lookup fails or says nothing', async () => {
    const fail = async () => Promise.reject(new Error('offline'));
    expect(await detectRegion({ ...base, fetchTrace: fail })).toBe('standard');
    expect(await detectRegion({ ...base, fetchTrace: fail, timeZone: () => 'Europe/Madrid' })).toBe('strict');
    expect(await detectRegion({ ...base, fetchTrace: async () => '' , timeZone: () => 'Europe/Rome' })).toBe('strict');
  });

  it('falls back to the time zone when the lookup is too slow', async () => {
    const slow = () => new Promise<string>((r) => setTimeout(() => r(trace('IN')), 200));
    expect(await detectRegion({ ...base, fetchTrace: slow, timeZone: () => 'Europe/Oslo', timeoutMs: 20 })).toBe('strict');
  });

  it('is strict when nothing can be worked out', async () => {
    const fail = async () => Promise.reject(new Error('offline'));
    const noZone = () => {
      throw new Error('no Intl');
    };
    expect(await detectRegion({ ...base, fetchTrace: fail, timeZone: noZone })).toBe('strict');
    expect(await detectRegion({ ...base, fetchTrace: async () => trace('XX') })).toBe('strict');
  });

  it('lets the testing override win over everything', async () => {
    expect(await detectRegion({ ...base, search: '?privacy_region=eu', fetchTrace: async () => trace('IN') })).toBe('strict');
    expect(await detectRegion({ search: '?privacy_region=other', session: memoryStorage(), fetchTrace: async () => trace('FR') })).toBe('standard');
  });
});
