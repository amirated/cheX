import { useEffect, useState } from 'react';
import { USERNAME_RE, checkUsername, claimUsername, signOut } from '../../account/account';

type Check = { state: 'idle' | 'checking' | 'ok' | 'bad'; message?: string };

/** Signed in for the first time: choose a unique, permanent username. */
export function UsernamePicker({ email }: { email: string | null }) {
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
    setError(await claimUsername(name.trim()));
    setSaving(false);
  };

  return (
    <div className="account-backdrop">
      <form className="account-card" aria-label="Choose a username" role="dialog" aria-modal="true" onSubmit={submit}>
        <span className="codex-kicker">One more step</span>
        <h2>Choose a username</h2>
        <p>This is how opponents see you. It can't be changed later.</p>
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
            Sign out
          </button>
        </div>
        {email && <p className="account-fine">Signed in as {email}</p>}
      </form>
    </div>
  );
}
