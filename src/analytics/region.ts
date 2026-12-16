/**
 * Where the visitor is, as far as analytics needs to know: in a region with GDPR-style rules
 * ("strict"), or anywhere else ("standard").
 *
 * Strict visitors are tracked cookieless (nothing stored in the browser) and never recorded.
 * When the country can't be worked out, the visitor is treated as strict.
 */

export type PrivacyRegion = 'strict' | 'standard';

/**
 * Countries where GDPR (or the UK and Swiss equivalents) applies, as ISO 3166-1 alpha-2 codes,
 * the form Cloudflare reports. Includes territories that have their own codes.
 */
export const STRICT_COUNTRIES: ReadonlySet<string> = new Set([
  // EU member states
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV',
  'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
  // EU territories with their own codes: French overseas departments, Saint Martin, Åland
  'GF', 'GP', 'MQ', 'RE', 'YT', 'MF', 'AX',
  // Rest of the EEA
  'IS', 'LI', 'NO',
  // United Kingdom, Switzerland, and places that follow their own versions of the rules
  'GB', 'CH', 'GI', 'GG', 'JE', 'IM',
]);

/** Time zones that place a visitor in Europe or its Atlantic islands, for when the country is unknown. */
const STRICT_TIME_ZONE = /^(Europe\/|Atlantic\/(Azores|Madeira|Canary|Faroe|Reykjavik)|Arctic\/Longyearbyen)/;

/** `?privacy_region=eu` (or `other`) on any page: test either setup from anywhere. Kept for the tab. */
const OVERRIDE_PARAM = 'privacy_region';
const OVERRIDE_KEY = 'voltchess:privacyRegion';

export function regionForCountry(country: string | null | undefined): PrivacyRegion {
  if (!country || country === 'XX' || country === 'T1') return 'strict'; // unknown, or Tor
  return STRICT_COUNTRIES.has(country.toUpperCase()) ? 'strict' : 'standard';
}

export function regionForTimeZone(timeZone: string | null | undefined): PrivacyRegion {
  if (!timeZone) return 'strict';
  return STRICT_TIME_ZONE.test(timeZone) ? 'strict' : 'standard';
}

/** The testing override, from the URL (which also saves it for the tab) or from earlier in the tab. */
export function regionOverride(search: string, session: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null): PrivacyRegion | null {
  const value = new URLSearchParams(search).get(OVERRIDE_PARAM);
  const parsed = value === 'eu' ? 'strict' : value === 'other' ? 'standard' : null;
  try {
    if (value === 'off') session?.removeItem(OVERRIDE_KEY);
    else if (parsed) session?.setItem(OVERRIDE_KEY, parsed);
    const saved = session?.getItem(OVERRIDE_KEY);
    return parsed ?? (saved === 'strict' || saved === 'standard' ? saved : null);
  } catch {
    return parsed;
  }
}

/** The `loc=` line of Cloudflare's /cdn-cgi/trace. */
export function countryFromTrace(trace: string): string | null {
  return /^loc=([A-Z0-9]{2})$/m.exec(trace)?.[1] ?? null;
}

/** Where `detectRegion` gets its facts; each defaults to the real browser source. */
export interface RegionSources {
  /** The page's query string, for the testing override. */
  search?: string;
  /** Where the override is kept for the rest of the tab. */
  session?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  /** The text of Cloudflare's /cdn-cgi/trace on this site. */
  fetchTrace?: () => Promise<string>;
  /** The browser's IANA time zone. */
  timeZone?: () => string | undefined;
  /** How long to wait for the trace before falling back to the time zone. */
  timeoutMs?: number;
}

/**
 * The visitor's region: the override if set, else the country Cloudflare sees, else the
 * browser's time zone, else strict.
 */
export async function detectRegion(sources: RegionSources = {}): Promise<PrivacyRegion> {
  const {
    search = location.search,
    session = safeSession(),
    fetchTrace = () => fetch('/cdn-cgi/trace', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')),
    timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    timeoutMs = 2500,
  } = sources;
  const override = regionOverride(search, session);
  if (override) return override;
  try {
    const country = countryFromTrace(await withTimeout(fetchTrace(), timeoutMs));
    if (country) return regionForCountry(country);
  } catch {
    // Not behind Cloudflare (for example a local preview), or the lookup failed: use the time zone.
  }
  try {
    return regionForTimeZone(timeZone());
  } catch {
    return 'strict';
  }
}

function safeSession(): Storage | null {
  try {
    return sessionStorage;
  } catch {
    return null;
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}
