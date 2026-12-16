import { useEffect, useState } from 'react';
import { USERNAME_RE, checkUsername, claimUsername, refreshMe, signOut } from '../../account/account';

type Check = { state: 'idle' | 'checking' | 'ok' | 'bad'; message?: string };

/**
 * Signed in without a username: choose one (unique, permanent). Signing in is optional, but a
 * signed-in player can't play until they have a name, so this stays up until then; the only
 * way past it is signing out (and playing as a guest). While the account is still loading,
 * or couldn't be loaded, it says so and offers a retry instead.
 */
export function UsernamePicker({ email, loaded, error: loadError }: { email: string | null; loaded: boolean; error: string | null }) {
  const [name, setName] = useState('');
  const [check, setCheck] = useState<Check>({ state: 'idle' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live availability, debounced; the shape is checked locally first.
  useEffect(() => {
    const n = name.trim();
    if (!n) return setCheck({ state: 'idle' });
    if (!USERNAME_RE.test(n)) return setCheck({ state: 'bad', message: '3–16 letters, digits or _' });
    setCheck({ state: 'checking' });
    let live = true;
    const t = setTimeout(async () => {
      const r = await checkUsername(n);
      if (live) setCheck(r.available ? { state: 'ok', message: 'Available' } : { state: 'bad', message: r.error ?? 'Not available' });
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [name]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (check.state !== 'ok' || saving) return;
    setSaving(true);
    const failed = await claimUsername(name.trim());
    setError(failed);
    setSaving(false);
    // A room opened before the name existed refused this player's seat: join it again now.
    if (!failed && new URLSearchParams(location.search).has('room')) location.reload();
  };

  if (!loaded) {
    return (
      <div className="account-backdrop">
        <section className="account-card" aria-label="Loading your account" role="dialog" aria-modal="true">
          <span className="codex-kicker">Signed in</span>
          <h2>{loadError ? `Couldn't load your account` : 'Loading your account…'}</h2>
          {loadError && <p className="account-error">{loadError}</p>}
          <div className="account-actions">
            {loadError && (
              <button type="button" className="reset" onClick={() => void refreshMe()}>
                Try again
              </button>
            )}
            <button type="button" className="ghost" onClick={() => void signOut()}>
              Sign out and play as a guest
            </button>
          </div>
          {email && (
            <p className="account-fine">
              Signed in as <span data-private>{email}</span>
            </p>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="account-backdrop">
      <form className="account-card" aria-label="Choose a username" role="dialog" aria-modal="true" onSubmit={submit}>
        <span className="codex-kicker">One more step</span>
        <h2>Choose a username</h2>
        <p>You need one to play while signed in. It's how opponents see you, and it can't be changed later.</p>
        <label className="username-field">
          <input
            autoFocus
            value={name}
            maxLength={16}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="username"
            placeholder="e.g. quiet_knight"
            onChange={(e) => setName(e.target.value.replace(/\s/g, ''))}
            aria-describedby="username-hint"
          />
          <span id="username-hint" className={`username-hint is-${check.state}`} aria-live="polite">
            {check.state === 'checking' ? 'Checking…' : check.message ?? '3–16 letters, digits or _'}
          </span>
        </label>
        {error && <p className="account-error">{error}</p>}
        <div className="account-actions">
          <button type="submit" className="reset" disabled={check.state !== 'ok' || saving}>
            {saving ? 'Saving…' : 'Save username'}
          </button>
          <button type="button" className="ghost" onClick={() => void signOut()}>
            Sign out and play as a guest
          </button>
        </div>
        {email && (
            <p className="account-fine">
              Signed in as <span data-private>{email}</span>
            </p>
          )}
      </form>
    </div>
  );
}
