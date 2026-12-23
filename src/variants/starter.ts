/**
 * What a first-time player meets, one cartridge at a time: the starter is already in the bay
 * for their first game, and after a finished local game the result card offers a second one.
 */
export const STARTER_MOD = 'knightCamel';
/** Offered second. The research run found it a clear boost that favours neither colour. */
const SECOND_MOD = 'rookSlip';

/** Kept from the old five-step tour, so players who took it don't see the hint. */
const HINT_KEY = 'voltchess:tour';
const OFFER_KEY = 'voltchess:second';

function has(key: string): boolean {
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    return true; // no storage: don't repeat it on every visit
  }
}

function remember(key: string) {
  try {
    localStorage.setItem(key, 'done');
  } catch {
    /* session only */
  }
}

export const hintDone = () => has(HINT_KEY);
export const rememberHint = () => remember(HINT_KEY);
export const rememberOffer = () => remember(OFFER_KEY);

/** The bay for a device with nothing saved: earlier players keep the classic bay they left. */
export const defaultLoadout = (): string[] => {
  try {
    return localStorage.getItem(HINT_KEY) === null ? [STARTER_MOD] : [];
  } catch {
    return [STARTER_MOD];
  }
};

/** The cartridge to offer after a game: once, and only to someone playing with exactly one. */
export function secondModFor(loadout: string[]): string | null {
  if (loadout.length !== 1 || has(OFFER_KEY)) return null;
  return loadout[0] === SECOND_MOD ? STARTER_MOD : SECOND_MOD;
}
